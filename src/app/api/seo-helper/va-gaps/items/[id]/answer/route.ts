import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/keyword-map/server";
import { aiRateLimiter } from "@/lib/rate-limit";
import { generateVaGapAnswer, type VaGapStatus } from "@/lib/va-gaps";

export const maxDuration = 120;

/** Lässt die KI die Antwort auf eine gespeicherte Frage neu schreiben. */
export async function POST(_request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireUser({ write: true });
  if (error) return error;

  const { success, resetIn } = aiRateLimiter.check(user.id);
  if (!success) {
    return NextResponse.json(
      { error: `Rate limit erreicht. Bitte warte ${resetIn} Sekunden.` },
      { status: 429, headers: { "Retry-After": String(resetIn) } }
    );
  }

  const { id } = await ctx.params;
  const item = await prisma.vaGapItem.findUnique({ where: { id }, include: { set: true } });
  if (!item) return NextResponse.json({ error: "Nicht gefunden" }, { status: 404 });

  try {
    const answer = await generateVaGapAnswer({
      keyword: item.set.keyword,
      question: item.question,
      status: item.status as VaGapStatus,
      evidence: item.evidence,
      url: item.url,
      language: item.set.language,
    });
    await prisma.vaGapItem.update({
      where: { id },
      data: { answer, answerError: null, approvedAt: null, approvedById: null },
    });
    return NextResponse.json({ answer });
  } catch (e) {
    console.error("[va-gaps] regenerate", id, e);
    return NextResponse.json({ error: "Fehler bei der Generierung der Antwort" }, { status: 500 });
  }
}
