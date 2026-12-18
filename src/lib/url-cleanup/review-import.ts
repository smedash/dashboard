import ExcelJS from "exceljs";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { lookupInventoryId, toUrlKey } from "./normalize";
import { isValidOwnerEmail } from "./owner";
import { parseRecommendation, parseReviewDecision, type ReviewDecision } from "./review";

const MAX_TEXT = 2000;
const MAX_SHORT = 200;

export const REVIEW_FIELDS = [
  "area",
  "owner",
  "businessContactEmail",
  "reviewRecommendation",
  "reviewDecision",
  "reviewRationale",
  "reviewRedirect",
  "reviewTodo",
  "reviewComment",
] as const;
export type ReviewField = (typeof REVIEW_FIELDS)[number];

/** Spaltenköpfe (normalisiert, ohne Klammerzusätze) → Feld. Export und bearbeitete Listen der Product Owner. */
const HEADER_ALIASES: Record<string, ReviewField | "url"> = {
  url: "url",
  area: "area",
  "content owner": "owner",
  owner: "owner",
  "zuständig mail": "owner",
  "business contact": "businessContactEmail",
  recommendation: "reviewRecommendation",
  status: "reviewRecommendation",
  decision: "reviewDecision",
  entscheidung: "reviewDecision",
  rationale: "reviewRationale",
  redirect: "reviewRedirect",
  "to do": "reviewTodo",
  todo: "reviewTodo",
  comment: "reviewComment",
  kommentar: "reviewComment",
};

function normalizeHeader(raw: string): string {
  return raw
    .replace(/\(.*?\)/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function fieldForHeader(raw: string): ReviewField | "url" | null {
  const h = normalizeHeader(raw);
  if (!h) return null;
  if (HEADER_ALIASES[h]) return HEADER_ALIASES[h];
  if (h.startsWith("redirect")) return "reviewRedirect";
  if (h.startsWith("comment")) return "reviewComment";
  return null;
}

function cellText(cell: ExcelJS.Cell): string {
  const v = cell.value;
  if (v == null) return "";
  if (typeof v === "object" && "hyperlink" in v) return String(v.text ?? v.hyperlink ?? "").trim();
  return String(cell.text ?? "").trim();
}

type ParsedRow = { rowNumber: number; url: string; values: Partial<Record<ReviewField, string>> };

export type ParsedReviewSheet = {
  sheetName: string;
  headerRow: number;
  columns: Array<{ header: string; field: ReviewField | "url" }>;
  ignoredColumns: string[];
  rows: ParsedRow[];
};

/** Sucht das Blatt mit URL-Spalte und Decision/Owner-Spalten; die Kopfzeile darf in den ersten 10 Zeilen liegen. */
export async function parseReviewWorkbook(buffer: ArrayBuffer): Promise<ParsedReviewSheet> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  const candidates = [...workbook.worksheets].sort((a, b) => {
    const score = (name: string) => (/kill/i.test(name) ? 0 : 1);
    return score(a.name) - score(b.name);
  });

  for (const sheet of candidates) {
    for (let rn = 1; rn <= Math.min(10, sheet.rowCount); rn++) {
      const row = sheet.getRow(rn);
      const columns: Array<{ col: number; header: string; field: ReviewField | "url" }> = [];
      const ignoredColumns: string[] = [];
      row.eachCell({ includeEmpty: false }, (cell, col) => {
        const header = cellText(cell);
        const field = fieldForHeader(header);
        if (field) columns.push({ col, header, field });
        else if (header) ignoredColumns.push(header);
      });
      const urlCol = columns.find((c) => c.field === "url");
      const reviewCols = columns.filter((c) => c.field !== "url");
      if (!urlCol || reviewCols.length === 0) continue;

      const seen = new Set<string>();
      const fieldCols = reviewCols.filter((c) => {
        if (seen.has(c.field)) {
          ignoredColumns.push(c.header);
          return false;
        }
        seen.add(c.field);
        return true;
      });

      const rows: ParsedRow[] = [];
      for (let r = rn + 1; r <= sheet.rowCount; r++) {
        const dataRow = sheet.getRow(r);
        const url = cellText(dataRow.getCell(urlCol.col));
        if (!url) continue;
        const values: Partial<Record<ReviewField, string>> = {};
        for (const c of fieldCols) {
          const text = cellText(dataRow.getCell(c.col));
          if (text) values[c.field as ReviewField] = text;
        }
        rows.push({ rowNumber: r, url, values });
      }

      return {
        sheetName: sheet.name,
        headerRow: rn,
        columns: [urlCol, ...fieldCols].map(({ header, field }) => ({ header, field })),
        ignoredColumns,
        rows,
      };
    }
  }
  throw new Error("Kein Blatt mit URL-Spalte und Decision/Owner-Spalten gefunden");
}

const CURRENT_SELECT = {
  id: true,
  url: true,
  area: true,
  ownerName: true,
  ownerEmail: true,
  businessContactEmail: true,
  reviewRecommendation: true,
  reviewDecision: true,
  reviewRationale: true,
  reviewRedirect: true,
  reviewTodo: true,
  reviewComment: true,
} as const;

type CurrentRow = Prisma.UrlInventoryGetPayload<{ select: typeof CURRENT_SELECT }>;

type NextValues = {
  area: string | null;
  ownerName: string | null;
  ownerEmail: string | null;
  businessContactEmail: string | null;
  reviewRecommendation: string | null;
  reviewDecision: string | null;
  reviewRationale: string | null;
  reviewRedirect: string | null;
  reviewTodo: string | null;
  reviewComment: string | null;
};

type PlannedUpdate = {
  id: string;
  next: NextValues;
  ownerChanged: boolean;
  reviewChanged: boolean;
  decisionChanged: boolean;
};

export type ReviewImportIssue = { row: number; url: string; message: string };

export type ReviewImportPlan = {
  rowCount: number;
  matched: number;
  unmatched: number;
  unmatchedSample: string[];
  rowsChanged: number;
  fieldChanges: Record<ReviewField, number>;
  decisionCounts: Record<ReviewDecision, number>;
  ownerConflicts: Array<{ url: string; current: string; next: string }>;
  issues: ReviewImportIssue[];
  updates: PlannedUpdate[];
};

function emptyFieldCounts(): Record<ReviewField, number> {
  return Object.fromEntries(REVIEW_FIELDS.map((f) => [f, 0])) as Record<ReviewField, number>;
}

/** Leere Zellen überschreiben nie bestehende Werte. */
export async function planReviewImport(sheet: ParsedReviewSheet): Promise<ReviewImportPlan> {
  const inventory = await prisma.urlInventory.findMany({
    select: { id: true, urlKey: true, urlKeyNoHtml: true },
  });
  const byKey = new Map<string, string>();
  const byNoHtml = new Map<string, string>();
  for (const r of inventory) {
    byKey.set(r.urlKey, r.id);
    if (!byNoHtml.has(r.urlKeyNoHtml)) byNoHtml.set(r.urlKeyNoHtml, r.id);
  }

  const issues: ReviewImportIssue[] = [];
  const unmatchedSample: string[] = [];
  let unmatched = 0;
  const byId = new Map<string, ParsedRow>();
  for (const row of sheet.rows) {
    const keys = toUrlKey(row.url);
    const id = keys ? lookupInventoryId(keys, byKey, byNoHtml) : undefined;
    if (!id) {
      unmatched++;
      if (unmatchedSample.length < 40) unmatchedSample.push(row.url);
      continue;
    }
    if (byId.has(id)) {
      issues.push({ row: row.rowNumber, url: row.url, message: "URL doppelt in der Liste, letzte Zeile gilt" });
    }
    byId.set(id, row);
  }

  const current = new Map<string, CurrentRow>();
  const ids = [...byId.keys()];
  for (let i = 0; i < ids.length; i += 1000) {
    const batch = await prisma.urlInventory.findMany({
      where: { id: { in: ids.slice(i, i + 1000) } },
      select: CURRENT_SELECT,
    });
    for (const r of batch) current.set(r.id, r);
  }

  const fieldChanges = emptyFieldCounts();
  const decisionCounts: Record<ReviewDecision, number> = { kill: 0, keep: 0, notAvailable: 0 };
  const ownerConflicts: ReviewImportPlan["ownerConflicts"] = [];
  const updates: PlannedUpdate[] = [];

  for (const [id, row] of byId) {
    const cur = current.get(id);
    if (!cur) continue;
    const v = row.values;
    const next: NextValues = {
      area: cur.area,
      ownerName: cur.ownerName,
      ownerEmail: cur.ownerEmail,
      businessContactEmail: cur.businessContactEmail,
      reviewRecommendation: cur.reviewRecommendation,
      reviewDecision: cur.reviewDecision,
      reviewRationale: cur.reviewRationale,
      reviewRedirect: cur.reviewRedirect,
      reviewTodo: cur.reviewTodo,
      reviewComment: cur.reviewComment,
    };
    const changed = new Set<ReviewField>();
    const setText = (field: Exclude<ReviewField, "owner">, value: string | undefined, max = MAX_TEXT) => {
      if (!value) return;
      const text = value.slice(0, max);
      if (next[field] !== text) {
        next[field] = text;
        changed.add(field);
      }
    };

    setText("area", v.area, MAX_SHORT);
    setText("reviewRationale", v.reviewRationale);
    setText("reviewRedirect", v.reviewRedirect);
    setText("reviewTodo", v.reviewTodo);
    setText("reviewComment", v.reviewComment);

    if (v.businessContactEmail) {
      const email = v.businessContactEmail.trim().toLowerCase();
      if (isValidOwnerEmail(email)) setText("businessContactEmail", email, MAX_SHORT);
      else issues.push({ row: row.rowNumber, url: row.url, message: `Business Contact ist keine Mailadresse: «${v.businessContactEmail}»` });
    }

    if (v.reviewDecision) {
      const decision = parseReviewDecision(v.reviewDecision);
      if (decision) {
        decisionCounts[decision]++;
        if (next.reviewDecision !== decision) {
          next.reviewDecision = decision;
          changed.add("reviewDecision");
        }
      } else {
        issues.push({ row: row.rowNumber, url: row.url, message: `Unbekannte Decision «${v.reviewDecision}» (erlaubt: Kill, Keep, Not available)` });
      }
    }

    if (v.reviewRecommendation && next.reviewDecision) {
      const rec = parseRecommendation(v.reviewRecommendation);
      if (rec) setText("reviewRecommendation", rec, MAX_SHORT);
    }

    if (v.owner) {
      const raw = v.owner.trim();
      const email = raw.toLowerCase();
      if (raw.includes("@") && !isValidOwnerEmail(email)) {
        issues.push({ row: row.rowNumber, url: row.url, message: `Content Owner ist keine gültige Mailadresse: «${raw}»` });
      } else {
        const isEmail = raw.includes("@");
        const name = raw.slice(0, MAX_SHORT);
        const differs = isEmail ? cur.ownerEmail !== email : cur.ownerName !== name || cur.ownerEmail !== null;
        if (differs) {
          next.ownerEmail = isEmail ? email.slice(0, MAX_SHORT) : null;
          next.ownerName = isEmail ? null : name;
          changed.add("owner");
          const currentLabel = cur.ownerEmail ?? cur.ownerName;
          if (currentLabel && ownerConflicts.length < 500) {
            ownerConflicts.push({ url: cur.url, current: currentLabel, next: raw });
          }
        }
      }
    }

    if (changed.size === 0) continue;
    for (const f of changed) fieldChanges[f]++;
    updates.push({
      id,
      next,
      ownerChanged: changed.has("owner"),
      reviewChanged: [...changed].some((f) => f.startsWith("review")),
      decisionChanged: changed.has("reviewDecision"),
    });
  }

  return {
    rowCount: sheet.rows.length,
    matched: byId.size,
    unmatched,
    unmatchedSample,
    rowsChanged: updates.length,
    fieldChanges,
    decisionCounts,
    ownerConflicts,
    issues,
    updates,
  };
}

export async function applyReviewImport(plan: ReviewImportPlan, source: string): Promise<string[]> {
  const BATCH = 500;
  const src = source.slice(0, MAX_SHORT);
  for (let i = 0; i < plan.updates.length; i += BATCH) {
    const tuples = plan.updates.slice(i, i + BATCH).map(
      (u) => Prisma.sql`(
        ${u.id}::text,
        ${u.next.area}::text,
        ${u.next.ownerName}::text,
        ${u.next.ownerEmail}::text,
        ${u.next.businessContactEmail}::text,
        ${u.next.reviewRecommendation}::text,
        ${u.next.reviewDecision}::text,
        ${u.next.reviewRationale}::text,
        ${u.next.reviewRedirect}::text,
        ${u.next.reviewTodo}::text,
        ${u.next.reviewComment}::text,
        ${u.ownerChanged}::boolean,
        ${u.reviewChanged}::boolean
      )`
    );
    await prisma.$executeRaw`
      UPDATE "UrlInventory" AS u SET
        "area" = v.area,
        "ownerName" = v.owner_name,
        "ownerEmail" = v.owner_email,
        "ownerUpdatedAt" = CASE WHEN v.owner_changed THEN NOW() ELSE u."ownerUpdatedAt" END,
        "businessContactEmail" = v.business_contact,
        "reviewRecommendation" = v.recommendation,
        "reviewDecision" = v.decision,
        "reviewRationale" = v.rationale,
        "reviewRedirect" = v.redirect,
        "reviewTodo" = v.todo,
        "reviewComment" = v.comment,
        "reviewSource" = CASE WHEN v.review_changed THEN ${src} ELSE u."reviewSource" END,
        "reviewUpdatedAt" = CASE WHEN v.review_changed THEN NOW() ELSE u."reviewUpdatedAt" END,
        "updatedAt" = NOW()
      FROM (VALUES ${Prisma.join(tuples)}) AS v(
        id, area, owner_name, owner_email, business_contact, recommendation, decision,
        rationale, redirect, todo, comment, owner_changed, review_changed
      )
      WHERE u.id = v.id
    `;
  }
  return plan.updates.filter((u) => u.decisionChanged).map((u) => u.id);
}
