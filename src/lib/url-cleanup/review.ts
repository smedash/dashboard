import { CLEANUP_STATUS_LABELS, isCleanupStatus, type CleanupStatus } from "./cleanup-status";

export const REVIEW_DECISIONS = ["kill", "keep", "notAvailable"] as const;
export type ReviewDecision = (typeof REVIEW_DECISIONS)[number];

export const REVIEW_DECISION_LABELS: Record<ReviewDecision, string> = {
  kill: "Kill",
  keep: "Keep",
  notAvailable: "Not available",
};

/** Filterwert für URLs ohne Entscheidung. */
export const REVIEW_DECISION_NONE = "none";

export function isReviewDecision(value: unknown): value is ReviewDecision {
  return typeof value === "string" && (REVIEW_DECISIONS as readonly string[]).includes(value);
}

function compact(value: string): string {
  return value.trim().toLowerCase().replace(/[\s_\-/.]+/g, "");
}

/** Excel-Wert wie «Kill», «keep», «Not available», «n/a» → Entscheidung; `null` wenn unbekannt. */
export function parseReviewDecision(raw: string): ReviewDecision | null {
  const v = compact(raw);
  if (v === "kill" || v === "delete" || v === "löschen") return "kill";
  if (v === "keep" || v === "behalten") return "keep";
  if (v === "notavailable" || v === "na" || v === "nichtverfügbar") return "notAvailable";
  return null;
}

export function parseRecommendation(raw: string): CleanupStatus | null {
  const v = compact(raw);
  if (v === "mustkeep") return "mustKeep";
  return isCleanupStatus(v) ? v : null;
}

export function formatReviewDecision(value: string | null | undefined): string {
  return isReviewDecision(value) ? REVIEW_DECISION_LABELS[value] : "";
}

export function formatRecommendation(value: string | null | undefined): string {
  return value && isCleanupStatus(value) ? CLEANUP_STATUS_LABELS[value] : "";
}
