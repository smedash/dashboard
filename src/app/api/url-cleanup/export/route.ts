import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  buildInventoryOrderBy,
  buildInventoryWhere,
  parseInventoryQuery,
} from "@/lib/url-cleanup/filters";
import ExcelJS from "exceljs";
import { displayCleanupStatus } from "@/lib/url-cleanup/cleanup-status";
import { syncCleanupStatusFromKillBand } from "@/lib/url-cleanup/recompute";
import {
  formatRecommendation,
  formatReviewDecision,
  REVIEW_DECISION_LABELS,
  REVIEW_DECISIONS,
} from "@/lib/url-cleanup/review";

export const maxDuration = 120;

export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await syncCleanupStatusFromKillBand();

  const q = parseInventoryQuery(request.nextUrl.searchParams);
  const where = buildInventoryWhere(q);
  const orderBy = buildInventoryOrderBy(q.sort, q.sortDir);

  const rows = await prisma.urlInventory.findMany({
    where,
    orderBy,
    take: 50000,
    include: {
      sitemaps: { include: { sitemap: { select: { sitemapUrl: true } } } },
    },
  });

  const workbook = new ExcelJS.Workbook();
  const ws = workbook.addWorksheet("Kill-Liste");
  ws.addRow([
    "URL",
    "Area",
    "Content Owner",
    "Business Contact",
    "Land",
    "Sprache",
    "Section",
    "Sitemaps",
    "GSC Klicks",
    "GSC Impressions",
    "GSC CTR",
    "GSC Position",
    "GSC Zeitraum",
    "Adobe Visits",
    "Adobe Pageviews",
    "Adobe UV",
    "Adobe Form Start",
    "Adobe Leads",
    "Adobe Segmente",
    "Time Spent Visits",
    "Time Spent <15s %",
    "Time Spent ≥1 min %",
    "Gated",
    "Gating-Rollen",
    "Gating-Status",
    "Page Title",
    "Fokuskeywords",
    "Top-Rank Keywords",
    "Labs Pos.",
    "Labs Volume",
    "Konfidenz",
    "Band",
    "Begründung",
    "Recommendation",
    "Decision",
    "Rationale",
    "Redirect",
    "To do",
    "Comment",
  ]);
  ws.getRow(1).font = { bold: true };
  ws.views = [{ state: "frozen", xSplit: 1, ySplit: 1 }];

  for (const r of rows) {
    ws.addRow([
      r.url,
      r.area,
      r.ownerEmail ?? r.ownerName,
      r.businessContactEmail,
      r.country,
      r.language,
      r.section,
      r.sitemaps.map((s) => s.sitemap.sitemapUrl).join("; "),
      r.gscClicks,
      r.gscImpressions,
      r.gscCtr,
      r.gscPosition,
      r.gscPeriod,
      r.aaVisits,
      r.aaPageViews,
      r.aaUniqueVisitors,
      r.aaFormStart,
      r.aaFormSuccess,
      r.aaSegments.join(", "),
      r.aaTimeSpentVisits,
      r.aaTimeSpentHasData ? Math.round(r.aaTimeSpentShortPct * 10) / 10 : "",
      r.aaTimeSpentHasData ? Math.round(r.aaTimeSpentEngagedPct * 10) / 10 : "",
      r.gatingHasData ? (r.gatingIsGated ? "ja" : "nein") : "",
      r.gatingRoles.join(", "),
      r.gatingStatus,
      r.gatingPageTitle,
      r.focusKeywords.join("; "),
      r.labsKeywords.join("; "),
      r.labsBestRank,
      r.labsMaxSearchVolume,
      r.killConfidence,
      r.killBand,
      r.killReason,
      formatRecommendation(r.reviewRecommendation) || displayCleanupStatus(r.killBand).label,
      formatReviewDecision(r.reviewDecision),
      r.reviewRationale,
      r.reviewRedirect,
      r.reviewTodo,
      r.reviewComment,
    ]);
  }

  const decisionCol = ws.getRow(1).values as unknown[];
  const decisionIdx = decisionCol.indexOf("Decision");
  const decisionValidation: ExcelJS.DataValidation = {
    type: "list",
    allowBlank: true,
    formulae: [`"${REVIEW_DECISIONS.map((d) => REVIEW_DECISION_LABELS[d]).join(",")}"`],
    showErrorMessage: true,
    errorTitle: "Ungültige Auswahl",
    error: "Bitte Kill, Keep oder Not available auswählen.",
  };
  for (let rn = 2; rn <= rows.length + 1; rn++) {
    ws.getRow(rn).getCell(decisionIdx).dataValidation = decisionValidation;
  }
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: ws.columnCount } };

  const buffer = await workbook.xlsx.writeBuffer();
  return new NextResponse(Buffer.from(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="url-cleanup-export.xlsx"`,
    },
  });
}
