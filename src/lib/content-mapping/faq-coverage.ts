import OpenAI from "openai";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { embedTexts, toVectorLiteral } from "./embeddings";

/** Kosinus-Ähnlichkeit, ab der ein Abschnitt als Kandidat gilt */
const MIN_SIMILARITY = 0.4;
const MAX_PAGES = 300;
const SECTIONS_PER_QUESTION = 20;
const URLS_PER_QUESTION = 5;
const SNIPPET_CHARS = 800;
const EVIDENCE_CHARS = 200;

export type FaqMatchStatus = "answered" | "partial";

export interface FaqCoverageMatch {
  inventoryId: string;
  url: string;
  title: string | null;
  heading: string | null;
  snippet: string;
  status: FaqMatchStatus;
  similarity: number;
}

export interface FaqCoverageResult {
  question: string;
  status: "found" | "partial" | "missing";
  matchType: "semantic" | "none";
  evidence?: string;
  confidence: number;
  matches: FaqCoverageMatch[];
}

export interface FaqCoverageScope {
  titleFilter: string;
  pagesMatched: number;
  pagesScanned: number;
}

export class FaqCoverageError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

interface SectionHit {
  inventoryId: string;
  url: string;
  title: string | null;
  heading: string | null;
  snippet: string;
  similarity: number;
}

function titleTerms(filter: string): string[] {
  return [...new Set(filter.toLowerCase().split(/\s+/).map((t) => t.trim()).filter((t) => t.length >= 2))];
}

/** Erfolgreich gecrawlte, indexierbare Seiten, deren Title alle Begriffe des Filters enthält (meiste Impressionen zuerst). */
async function findCandidatePages(terms: string[]) {
  const where: Prisma.UrlContentWhereInput = {
    status: "succeeded",
    OR: [{ robots: null }, { NOT: { robots: { contains: "noindex", mode: "insensitive" } } }],
    AND: terms.map((term) => ({ title: { contains: term, mode: "insensitive" as const } })),
  };
  const [total, rows] = await Promise.all([
    prisma.urlContent.count({ where }),
    prisma.urlContent.findMany({
      where,
      select: { id: true },
      orderBy: [{ inventory: { gscImpressions: "desc" } }, { id: "asc" }],
      take: MAX_PAGES,
    }),
  ]);
  return { total, contentIds: rows.map((r) => r.id) };
}

async function searchSections(vectors: number[][], contentIds: string[]): Promise<SectionHit[][]> {
  const literals = vectors.map(toVectorLiteral);
  const rows = await prisma.$queryRaw<Array<SectionHit & { pos: number }>>`
    WITH q AS MATERIALIZED (
      SELECT (t."ord" - 1)::int AS "pos", t."v"::vector AS "v"
      FROM unnest(${literals}::text[]) WITH ORDINALITY AS t("v", "ord")
    ),
    cand AS MATERIALIZED (
      SELECT s."id", subvector(s."embedding", 1, vector_dims(s."embedding")) AS "embedding"
      FROM "UrlContentSection" s
      WHERE s."embedding" IS NOT NULL AND s."contentId" = ANY(${contentIds}::text[])
    ),
    scored AS (
      SELECT q."pos", cand."id", cand."embedding" <=> q."v" AS "dist" FROM cand CROSS JOIN q
    ),
    ranked AS (
      SELECT "pos", "id", "dist", row_number() OVER (PARTITION BY "pos" ORDER BY "dist") AS "rn"
      FROM scored
      WHERE "dist" <= ${1 - MIN_SIMILARITY}::float
    )
    SELECT r."pos", i."id" AS "inventoryId", i."url", c."title", s."heading",
           left(s."text", ${SNIPPET_CHARS}::int) AS "snippet",
           (1 - r."dist")::float AS "similarity"
    FROM ranked r
    JOIN "UrlContentSection" s ON s."id" = r."id"
    JOIN "UrlContent" c ON c."id" = s."contentId"
    JOIN "UrlInventory" i ON i."id" = c."inventoryId"
    WHERE r."rn" <= ${SECTIONS_PER_QUESTION}::int
  `;
  const out: SectionHit[][] = vectors.map(() => []);
  for (const { pos, ...hit } of rows) out[pos].push(hit);
  return out;
}

/** Bester Abschnitt je URL. */
function bestPerUrl(hits: SectionHit[]): SectionHit[] {
  const byUrl = new Map<string, SectionHit>();
  for (const h of hits) {
    const prev = byUrl.get(h.inventoryId);
    if (!prev || h.similarity > prev.similarity) byUrl.set(h.inventoryId, h);
  }
  return [...byUrl.values()].sort((a, b) => b.similarity - a.similarity).slice(0, URLS_PER_QUESTION);
}

async function countEmbeddedSections(contentIds: string[]): Promise<number> {
  const rows = await prisma.$queryRaw<Array<{ count: number }>>`
    SELECT count(*)::int AS "count" FROM "UrlContentSection"
    WHERE "embedding" IS NOT NULL AND "contentId" = ANY(${contentIds}::text[])
  `;
  return rows[0]?.count ?? 0;
}

/** Lässt das Modell je Kandidat entscheiden, ob der Abschnitt die Frage beantwortet. Schlüssel: `${frage}.${kandidat}` (1-basiert). */
async function verifyCandidates(
  keyword: string,
  items: Array<{ question: string; candidates: SectionHit[] }>
): Promise<Map<string, string>> {
  const withCandidates = items.map((item, qi) => ({ ...item, qi })).filter((item) => item.candidates.length > 0);
  if (withCandidates.length === 0) return new Map();

  const block = withCandidates
    .map(({ question, candidates, qi }) => {
      const cands = candidates
        .map(
          (c, ci) =>
            `  [${qi + 1}.${ci + 1}] ${c.url}\n      Title: ${c.title ?? "-"}\n      Abschnitt: ${c.heading ?? "(Intro)"}\n      Text: ${c.snippet.replace(/\s+/g, " ").trim()}`
        )
        .join("\n");
      return `Frage ${qi + 1}: ${question}\n${cands}`;
    })
    .join("\n\n");

  const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  const completion = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    temperature: 0.2,
    response_format: { type: "json_object" },
    messages: [
      {
        role: "system",
        content: "Du bist ein SEO-Analyst und prüfst, ob Textabschnitte einer Website konkrete Fragen beantworten.",
      },
      {
        role: "user",
        content: `Zu FAQs rund um "${keyword}" wurden per semantischer Suche passende Abschnitte der Website gefunden. Prüfe für jeden Kandidaten:
- "answered": Der Abschnitt beantwortet die Frage inhaltlich (nicht zwingend wörtlich).
- "partial": Der Abschnitt beantwortet die Frage nur teilweise oder sehr knapp.
- "none": Der Abschnitt passt nur oberflächlich oder gar nicht.

${block}

Antworte NUR mit JSON in diesem Format:
{"results": [{"id": "1.1", "status": "answered|partial|none"}]}
Gib für jeden Kandidaten genau einen Eintrag zurück.`,
      },
    ],
  });

  const raw = completion.choices[0]?.message?.content ?? "{}";
  const parsed = JSON.parse(raw) as { results?: Array<{ id: string; status: string }> };
  return new Map((parsed.results ?? []).map((r) => [String(r.id).trim(), r.status]));
}

function evidenceOf(match: FaqCoverageMatch): string {
  const text = match.snippet.replace(/\s+/g, " ").trim();
  const short = text.length > EVIDENCE_CHARS ? `${text.slice(0, EVIDENCE_CHARS)}...` : text;
  return match.heading ? `${match.heading}: ${short}` : short;
}

/**
 * Prüft, wo im Content-Mapping die FAQs beantwortet werden. Durchsucht werden die Abschnitte aller Seiten,
 * deren Title den Filter enthält; die Treffer der semantischen Suche werden vom Modell bestätigt.
 */
export async function findFaqCoverage(params: {
  keyword: string;
  titleFilter: string;
  questions: string[];
}): Promise<{ results: FaqCoverageResult[]; scope: FaqCoverageScope }> {
  if (!process.env.OPENAI_API_KEY) throw new FaqCoverageError("OPENAI_API_KEY fehlt", 500);

  const terms = titleTerms(params.titleFilter);
  if (terms.length === 0) throw new FaqCoverageError("Bitte einen Begriff für den Title-Filter angeben");

  const { total, contentIds } = await findCandidatePages(terms);
  if (contentIds.length === 0) {
    throw new FaqCoverageError(`Im Content-Mapping gibt es keine gecrawlte Seite mit „${params.titleFilter}“ im Title`, 404);
  }
  if ((await countEmbeddedSections(contentIds)) === 0) {
    throw new FaqCoverageError(
      "Die gefundenen Seiten sind noch nicht eingebettet (npm run embed-content)",
      409
    );
  }

  const vectors = await embedTexts(params.questions);
  const hits = await searchSections(vectors, contentIds);
  const items = params.questions.map((question, qi) => ({ question, candidates: bestPerUrl(hits[qi]) }));
  const verdicts = await verifyCandidates(params.keyword, items);

  const results = items.map(({ question, candidates }, qi): FaqCoverageResult => {
    const matches: FaqCoverageMatch[] = [];
    candidates.forEach((c, ci) => {
      const status = verdicts.get(`${qi + 1}.${ci + 1}`);
      if (status !== "answered" && status !== "partial") return;
      matches.push({ ...c, status, similarity: Math.round(c.similarity * 1000) / 1000 });
    });
    matches.sort((a, b) => (a.status === b.status ? b.similarity - a.similarity : a.status === "answered" ? -1 : 1));

    const best = matches[0];
    if (!best) return { question, status: "missing", matchType: "none", confidence: 0, matches };
    return {
      question,
      status: best.status === "answered" ? "found" : "partial",
      matchType: "semantic",
      evidence: evidenceOf(best),
      confidence: Math.round(best.similarity * 100),
      matches,
    };
  });

  return { results, scope: { titleFilter: params.titleFilter, pagesMatched: total, pagesScanned: contentIds.length } };
}
