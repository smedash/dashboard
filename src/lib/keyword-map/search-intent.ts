import { prisma } from "@/lib/prisma";
import { fetchSearchIntent } from "@/lib/dataforseo";
import type { TopicSearchIntent } from "./shared";

/** Cache-Einträge älter als 30 Tage werden wie im Search-Intent-Cron neu abgefragt */
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

function parseSecondary(raw: string | null): TopicSearchIntent["secondary"] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** Gecachte Search Intents aus `SearchIntent` (gemeinsamer Cache mit Queries und Search-Intent-Cron). */
export async function loadSearchIntents(keywords: string[], language: string): Promise<Map<string, TopicSearchIntent>> {
  const out = new Map<string, TopicSearchIntent>();
  const lang = language.toLowerCase();
  for (let i = 0; i < keywords.length; i += 5000) {
    const rows = await prisma.searchIntent.findMany({
      where: { keyword: { in: keywords.slice(i, i + 5000) }, language: lang, updatedAt: { gte: new Date(Date.now() - MAX_AGE_MS) } },
      select: { keyword: true, intentLabel: true, intentProbability: true, secondaryIntents: true },
    });
    for (const r of rows) {
      out.set(r.keyword, { label: r.intentLabel, probability: r.intentProbability, secondary: parseSecondary(r.secondaryIntents) });
    }
  }
  return out;
}

/**
 * Fragt bis zu `limit` Keywords ohne (aktuellen) Cache-Eintrag bei DataForSEO Labs ab und cached sie in `SearchIntent`.
 * Keywords ohne Ergebnis werden nicht gecacht und zählen als `failed`.
 */
export async function fetchMissingSearchIntents(keywords: string[], language: string, limit: number) {
  const lang = language.toLowerCase();
  const cached = await loadSearchIntents(keywords, lang);
  const missing = keywords.filter((k) => !cached.has(k));
  const todo = missing.slice(0, limit);
  if (todo.length === 0) return { fetched: 0, failed: 0, remaining: 0 };

  const results = await fetchSearchIntent(todo, { language_code: lang });
  const byKeyword = new Map(results.map((r) => [r.keyword.toLowerCase(), r]));
  const rows = todo.flatMap((keyword) => {
    const r = byKeyword.get(keyword);
    return r
      ? [
          {
            keyword,
            language: lang,
            intentLabel: r.intentLabel,
            intentProbability: r.intentProbability,
            secondaryIntents: r.secondaryIntents ? JSON.stringify(r.secondaryIntents) : null,
          },
        ]
      : [];
  });
  if (rows.length > 0) {
    await prisma.$transaction([
      prisma.searchIntent.deleteMany({ where: { keyword: { in: rows.map((r) => r.keyword) }, language: lang } }),
      prisma.searchIntent.createMany({ data: rows, skipDuplicates: true }),
    ]);
  }
  return { fetched: rows.length, failed: todo.length - rows.length, remaining: missing.length - rows.length };
}
