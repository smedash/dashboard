import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/keyword-map/server";
import { loadApproverNames } from "@/lib/va-gaps";

/** Genehmigt eine KI-Antwort nach dem Fact-Check oder setzt sie wieder auf offen. Body: `{ approved: boolean }` */
export async function PATCH(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireUser({ write: true });
  if (error) return error;

  const { id } = await ctx.params;
  const body = (await request.json().catch(() => ({}))) as { approved?: unknown };
  if (typeof body.approved !== "boolean") {
    return NextResponse.json({ error: "Ungültige Anfrage" }, { status: 400 });
  }

  const item = await prisma.vaGapItem.findUnique({ where: { id }, select: { answer: true } });
  if (!item) return NextResponse.json({ error: "Nicht gefunden" }, { status: 404 });
  if (body.approved && !item.answer) {
    return NextResponse.json({ error: "Ohne Antwort kann nichts genehmigt werden" }, { status: 400 });
  }

  const updated = await prisma.vaGapItem.update({
    where: { id },
    data: body.approved ? { approvedAt: new Date(), approvedById: user.id } : { approvedAt: null, approvedById: null },
    select: { approvedAt: true, approvedById: true },
  });
  const names = await loadApproverNames([updated]);
  return NextResponse.json({
    approvedAt: updated.approvedAt?.toISOString() ?? null,
    approvedByName: updated.approvedById ? names.get(updated.approvedById) ?? null : null,
  });
}
