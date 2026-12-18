import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { canEdit } from "@/lib/rbac";
import { recomputeKillScores } from "@/lib/url-cleanup/recompute";
import { applyReviewImport, parseReviewWorkbook, planReviewImport } from "@/lib/url-cleanup/review-import";

export const maxDuration = 180;

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!canEdit(session.user.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Datei fehlt" }, { status: 400 });
    }
    const preview = form.get("preview") === "true";

    const sheet = await parseReviewWorkbook(await file.arrayBuffer());
    const plan = await planReviewImport(sheet);
    const { updates, ...summary } = plan;
    const result = {
      sheetName: sheet.sheetName,
      headerRow: sheet.headerRow,
      columns: sheet.columns,
      ignoredColumns: sheet.ignoredColumns,
      ...summary,
      issues: summary.issues.slice(0, 200),
    };

    if (preview) {
      return NextResponse.json({ preview: true, ...result });
    }

    const decisionIds = await applyReviewImport(plan, file.name);
    if (decisionIds.length > 0) await recomputeKillScores({ ids: decisionIds });

    return NextResponse.json({ ok: true, ...result, updated: updates.length, rescored: decisionIds.length });
  } catch (e) {
    console.error("[url-cleanup/review-import]", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Import fehlgeschlagen" },
      { status: 500 }
    );
  }
}
