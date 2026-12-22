import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/keyword-map/server";
import { aiRateLimiter } from "@/lib/rate-limit";
import { mapWithConcurrency } from "@/lib/concurrency";
import { generateVaGapAnswer, loadApproverNames, toVaGapSetDto, type VaGapStatus } from "@/lib/va-gaps";

export const maxDuration = 300;

const MAX_ITEMS = 50;
const ANSWER_CONCURRENCY = 4;
const CHECK_MODES = new Set(["live", "mapping", "site"]);

function str(value: unknown, max: number): string | null {
  return typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null;
}

export async function GET() {
  const { error } = await requireUser();
  if (error) return error;

  const sets = await prisma.vaGapSet.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { items: { orderBy: { position: "asc" } } },
  });
  const approverNames = await loadApproverNames(sets.flatMap((s) => s.items));
  return NextResponse.json({ sets: sets.map((s) => toVaGapSetDto(s, approverNames)) });
}

/**
 * Speichert die nicht oder nur teilweise beantworteten Fragen einer Prüfung und lässt die KI
 * zu jeder Frage eine ausführliche Antwort schreiben.
 * Body: `{ keyword, scope, checkMode, coverage, language, items: [{ question, searchIntent, status, evidence, url }] }`
 */
export async function POST(request: NextRequest) {
  const { user, error } = await requireUser({ write: true });
  if (error) return error;

  const { success, resetIn } = aiRateLimiter.check(user.id);
  if (!success) {
    return NextResponse.json(
      { error: `Rate limit erreicht. Bitte warte ${resetIn} Sekunden.` },
      { status: 429, headers: { "Retry-After": String(resetIn) } }
    );
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const keyword = str(body.keyword, 300);
  const scope = str(body.scope, 2000);
  const checkMode = typeof body.checkMode === "string" && CHECK_MODES.has(body.checkMode) ? body.checkMode : null;
  const coverage = typeof body.coverage === "number" ? Math.max(0, Math.min(100, Math.round(body.coverage))) : 0;
  const language = str(body.language, 10) ?? "de";
  const items = (Array.isArray(body.items) ? body.items : [])
    .slice(0, MAX_ITEMS)
    .map((raw) => {
      const item = (raw ?? {}) as Record<string, unknown>;
      return {
        question: str(item.question, 1000),
        searchIntent: str(item.searchIntent, 50),
        status: item.status === "missing" || item.status === "partial" ? (item.status as VaGapStatus) : null,
        evidence: str(item.evidence, 4000),
        url: str(item.url, 2000),
      };
    })
    .filter((i): i is typeof i & { question: string; status: VaGapStatus } => !!i.question && !!i.status);

  if (!keyword || !scope || !checkMode || items.length === 0) {
    return NextResponse.json({ error: "Ungültige Anfrage" }, { status: 400 });
  }
  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json({ error: "ANTHROPIC_API_KEY ist nicht konfiguriert" }, { status: 500 });
  }

  try {
    const set = await prisma.vaGapSet.create({
      data: {
        keyword,
        scope,
        checkMode,
        coverage,
        language,
        createdById: user.id,
        items: { create: items.map((item, position) => ({ ...item, position })) },
      },
      include: { items: { orderBy: { position: "asc" } } },
    });

    await mapWithConcurrency(set.items, ANSWER_CONCURRENCY, async (item) => {
      try {
        const answer = await generateVaGapAnswer({ ...item, status: item.status as VaGapStatus, keyword, language });
        await prisma.vaGapItem.update({ where: { id: item.id }, data: { answer, answerError: null } });
      } catch (e) {
        console.error("[va-gaps] answer", item.id, e);
        await prisma.vaGapItem.update({
          where: { id: item.id },
          data: { answerError: e instanceof Error ? e.message.slice(0, 500) : "Unbekannter Fehler" },
        });
      }
    });

    const saved = await prisma.vaGapSet.findUniqueOrThrow({
      where: { id: set.id },
      include: { items: { orderBy: { position: "asc" } } },
    });
    return NextResponse.json({ set: toVaGapSetDto(saved) });
  } catch (e) {
    console.error("[va-gaps] POST", e);
    return NextResponse.json({ error: "Fehler beim Speichern der Verbesserungsvorschläge" }, { status: 500 });
  }
}
