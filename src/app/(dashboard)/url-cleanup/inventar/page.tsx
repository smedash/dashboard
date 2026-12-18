"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CleanupStatusBadge } from "@/components/url-cleanup/CleanupStatusBadge";
import { FilterBar } from "@/components/url-cleanup/FilterBar";
import { KillBadge } from "@/components/url-cleanup/KillBadge";
import { RankedKeywordsSyncPanel } from "@/components/url-cleanup/RankedKeywordsSyncPanel";
import { StatusDistributionChart } from "@/components/url-cleanup/StatusDistributionChart";
import { ThresholdPanel } from "@/components/url-cleanup/ThresholdPanel";
import {
  emptyCleanupStatusCounts,
  formatCleanupStatus,
  type CleanupStatusCounts,
} from "@/lib/url-cleanup/cleanup-status";
import {
  EMPTY_FILTERS,
  filtersToParams,
  type InventoryFilters,
} from "@/components/url-cleanup/filter-state";
import { ReviewImport } from "@/components/url-cleanup/ReviewImport";
import { formatRecommendation, formatReviewDecision } from "@/lib/url-cleanup/review";
import { useMessages } from "@/i18n/I18nProvider";
import { urlCleanupMessages } from "@/i18n/messages/url-cleanup";

type Row = {
  id: string;
  url: string;
  country: string | null;
  language: string | null;
  section: string | null;
  gscClicks: number;
  gscImpressions: number;
  gscPeriod: string | null;
  aaVisits: number;
  aaFormSuccess: number;
  aaHasData: boolean;
  aaSegments: string[];
  aaTimeSpentVisits: number;
  aaTimeSpentShortPct: number;
  aaTimeSpentEngagedPct: number;
  aaTimeSpentHasData: boolean;
  gatingHasData: boolean;
  gatingIsGated: boolean;
  gatingRoles: string[];
  gatingStatus: string | null;
  gatingLiveCopy: string | null;
  gatingPageTitle: string | null;
  gatingBrowserTitle: string | null;
  focusKeywords: string[];
  labsKeywords: string[];
  labsBestRank: number | null;
  labsMaxSearchVolume: number | null;
  labsHasData: boolean;
  killConfidence: number;
  killReason: string;
  killBand: string;
  cleanupStatus: string;
  lastmod: string | null;
  area: string | null;
  ownerName: string | null;
  ownerEmail: string | null;
  businessContactEmail: string | null;
  reviewDecision: string | null;
  reviewRecommendation: string | null;
  reviewRationale: string | null;
  reviewRedirect: string | null;
  reviewTodo: string | null;
  reviewComment: string | null;
  reviewSource: string | null;
  reviewUpdatedAt: string | null;
};

const DECISION_CLASS: Record<string, string> = {
  kill: "border-red-300 text-red-700 dark:border-red-700 dark:text-red-300",
  keep: "border-green-300 text-green-700 dark:border-green-700 dark:text-green-300",
  notAvailable: "border-slate-300 text-slate-600 dark:border-slate-600 dark:text-slate-300",
};

function DecisionBadge({ decision }: { decision: string | null }) {
  const label = formatReviewDecision(decision);
  if (!label || !decision) return null;
  return (
    <span className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-medium ${DECISION_CLASS[decision] ?? ""}`}>
      PO: {label}
    </span>
  );
}

type LabsRow = { keyword: string; rankGroup: number; searchVolume: number | null };

export default function InventarPage() {
  const t = useMessages(urlCleanupMessages);
  const [filters, setFilters] = useState<InventoryFilters>(EMPTY_FILTERS);
  const [debounced, setDebounced] = useState(filters);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [rows, setRows] = useState<Row[]>([]);
  const [facets, setFacets] = useState<{ countries: string[]; languages: string[]; areas?: string[] }>({
    countries: [],
    languages: [],
  });
  const [importOpen, setImportOpen] = useState(false);
  const [sitemaps, setSitemaps] = useState<Array<{ id: string; sitemapUrl: string; countryPath: string | null }>>(
    []
  );
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [detail, setDetail] = useState<Row | null>(null);
  const [labs, setLabs] = useState<Record<string, LabsRow[]>>({});
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [statusCounts, setStatusCounts] = useState<CleanupStatusCounts>(emptyCleanupStatusCounts);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(filters);
      setPage(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [filters]);

  useEffect(() => {
    fetch("/api/url-cleanup/dimensions")
      .then((r) => r.json())
      .then((d) => setSitemaps(d.sitemaps ?? []))
      .catch(() => setSitemaps([]));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    const params = filtersToParams(debounced, page);
    const res = await fetch(`/api/url-cleanup/inventory?${params.toString()}`);
    const data = await res.json();
    setRows(data.rows ?? []);
    setTotal(data.total ?? 0);
    if (data.statusCounts) setStatusCounts(data.statusCounts);
    if (data.facets) setFacets(data.facets);
    setLoading(false);
  }, [debounced, page]);

  useEffect(() => {
    load().catch(() => setLoading(false));
  }, [load]);

  useEffect(() => {
    if (rows.length === 0) return;
    const items = rows.map((r) => ({ id: r.id, url: r.url }));
    (async () => {
      const cached = await fetch("/api/keyword-mapping/ranked-keywords", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items, useCache: true }),
      });
      const cacheData = await cached.json();
      const byId = (cacheData.byId ?? {}) as Record<string, { keywords?: LabsRow[] }>;
      const next: Record<string, LabsRow[]> = {};
      for (const r of rows) {
        const kws = byId[r.id]?.keywords;
        if (kws && kws.length > 0) next[r.id] = kws;
        else next[r.id] = r.labsKeywords.map((keyword) => ({ keyword, rankGroup: 0, searchVolume: null }));
      }
      setLabs((prev) => ({ ...prev, ...next }));
    })().catch(() => undefined);
  }, [rows]);

  const pageCount = Math.max(1, Math.ceil(total / 25));

  const exportHref = useMemo(() => {
    const p = filtersToParams(debounced, 0, 50000);
    p.delete("page");
    return `/api/url-cleanup/export?${p.toString()}`;
  }, [debounced]);

  async function setStatus(status: string) {
    const ids = [...selected];
    if (ids.length === 0) return;
    const res = await fetch("/api/url-cleanup/flags", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids, status }),
    });
    const data = await res.json();
    if (!res.ok) {
      setStatusMsg(data.error || t.error);
      return;
    }
    const kept = Array.isArray(data.languageKeptIds) ? data.languageKeptIds.length : 0;
    if (kept > 0 && status !== "keep") {
      const stayed = kept === 1 ? t.inventory.keptOne : t.inventory.keptMany(kept);
      setStatusMsg(
        kept === ids.length ? stayed : `${t.inventory.moved(ids.length - kept, formatCleanupStatus(status))}. ${stayed}`
      );
    } else {
      setStatusMsg(t.inventory.moved(ids.length, formatCleanupStatus(status)));
    }
    setSelected(new Set());
    load();
  }

  return (
    <div className="space-y-4">
      <ThresholdPanel onSaved={() => load()} />
      <FilterBar
        filters={filters}
        onChange={setFilters}
        facets={facets}
        sitemaps={sitemaps}
      />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        <RankedKeywordsSyncPanel onDone={() => load()} />
        <StatusDistributionChart counts={statusCounts} total={total} loading={loading} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-slate-500">
          {total.toLocaleString(t.displayLocale)} URLs
        </span>
        <a
          href={exportHref}
          className="px-3 py-1.5 text-sm rounded-lg bg-slate-800 text-white dark:bg-slate-100 dark:text-slate-900"
        >
          {t.inventory.excelExport}
        </a>
        <button
          type="button"
          onClick={() => setImportOpen((v) => !v)}
          className="px-3 py-1.5 text-sm rounded-lg border border-slate-300 dark:border-slate-600"
        >
          {t.inventory.excelImport}
        </button>
        <button type="button" className="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-600" onClick={() => setStatus("kill")}>
          {t.inventory.markKill}
        </button>
        <button type="button" className="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-600" onClick={() => setStatus("keep")}>
          Keep
        </button>
        <button type="button" className="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-600" onClick={() => setStatus("candidate")}>
          Candidate
        </button>
        {statusMsg && <span className="text-xs text-slate-500">{statusMsg}</span>}
      </div>

      {importOpen && <ReviewImport onClose={() => setImportOpen(false)} onImported={() => load()} />}

      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 overflow-x-auto">
        <table className="w-full min-w-[70rem] table-fixed text-sm">
          <thead className="bg-slate-50 dark:bg-slate-900/40 text-xs uppercase text-slate-500">
            <tr>
              <th className="w-10 px-3 py-2">
                <input
                  type="checkbox"
                  checked={rows.length > 0 && rows.every((r) => selected.has(r.id))}
                  onChange={(e) => {
                    if (e.target.checked) setSelected(new Set(rows.map((r) => r.id)));
                    else setSelected(new Set());
                  }}
                />
              </th>
              <th className="w-[26%] px-3 py-2 text-left">{t.inventory.columns.url}</th>
              <th className="w-24 px-3 py-2 text-left">{t.inventory.columns.confidence}</th>
              <th className="px-3 py-2 text-left">{t.inventory.columns.reason}</th>
              <th className="w-24 px-3 py-2 text-right">{t.inventory.columns.gsc}</th>
              <th className="w-24 px-3 py-2 text-right">{t.inventory.columns.adobe}</th>
              <th className="w-36 px-3 py-2 text-left">{t.inventory.columns.focusKeywords}</th>
              <th className="w-44 px-3 py-2 text-left">{t.inventory.columns.rankedKeywords}</th>
              <th className="w-24 px-3 py-2 text-left">{t.inventory.columns.status}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
            {loading && (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center text-slate-500">
                  {t.loading}
                </td>
              </tr>
            )}
            {!loading && rows.length === 0 && (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center text-slate-500">
                  {t.inventory.noResults}
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-700/40">
                <td className="px-3 py-2 align-top">
                  <input
                    type="checkbox"
                    checked={selected.has(r.id)}
                    onChange={(e) => {
                      const n = new Set(selected);
                      if (e.target.checked) n.add(r.id);
                      else n.delete(r.id);
                      setSelected(n);
                    }}
                  />
                </td>
                <td className="px-3 py-2 overflow-hidden align-top">
                  <button
                    type="button"
                    onClick={() => setDetail(r)}
                    className="text-left text-blue-600 dark:text-blue-400 hover:underline block w-full min-w-0 break-all line-clamp-2"
                    title={r.url}
                  >
                    {r.url.replace("https://www.ubs.com", "")}
                  </button>
                  <div className="text-[10px] text-slate-400 uppercase truncate">
                    {[r.country, r.language, r.section].filter(Boolean).join(" / ")}
                  </div>
                </td>
                <td className="px-3 py-2 overflow-hidden align-top">
                  <KillBadge score={r.killConfidence} band={r.killBand} />
                </td>
                <td className="px-3 py-2 overflow-hidden align-top">
                  <span className="line-clamp-3 break-words text-xs text-slate-600 dark:text-slate-300" title={r.killReason}>
                    {r.killReason}
                  </span>
                </td>
                <td className="px-3 py-2 text-right tabular-nums text-xs align-top overflow-hidden">
                  {r.gscClicks.toLocaleString(t.displayLocale)} / {r.gscImpressions.toLocaleString(t.displayLocale)}
                  <div className="text-[10px] text-slate-400">{r.gscPeriod ?? ""}</div>
                </td>
                <td className="px-3 py-2 text-right tabular-nums text-xs align-top overflow-hidden">
                  {t.inventory.visits(r.aaVisits.toLocaleString(t.displayLocale))}
                  <div className="text-[10px] text-slate-400">{t.inventory.leads(r.aaFormSuccess)}</div>
                  {r.aaTimeSpentHasData && (
                    <div className="text-[10px] text-slate-400">
                      {Math.round(r.aaTimeSpentShortPct)}% &lt;15s · {Math.round(r.aaTimeSpentEngagedPct)}% ≥1m
                    </div>
                  )}
                  {r.gatingIsGated && (
                    <div className="text-[10px] text-amber-700 dark:text-amber-300 truncate" title={r.gatingRoles.join(", ")}>
                      gated
                    </div>
                  )}
                </td>
                <td className="px-3 py-2 text-xs align-top overflow-hidden">
                  {r.focusKeywords.length ? (
                    <span className="line-clamp-2 break-words">{r.focusKeywords.join(", ")}</span>
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </td>
                <td className="px-3 py-2 text-xs align-top overflow-hidden">
                  {(labs[r.id] ?? []).length > 0 ? (
                    <span className="line-clamp-2 break-words">
                      {(labs[r.id] ?? [])
                        .slice(0, 5)
                        .map((k) => `${k.keyword} (Pos. ${k.rankGroup}${k.searchVolume != null ? `, ${k.searchVolume}` : ""})`)
                        .join("; ")}
                    </span>
                  ) : r.labsKeywords.length > 0 ? (
                    <span className="line-clamp-2 break-words">{r.labsKeywords.join("; ")}</span>
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </td>
                <td className="px-3 py-2 text-xs align-top overflow-hidden space-y-1">
                  <CleanupStatusBadge killBand={r.killBand} />
                  <div>
                    <DecisionBadge decision={r.reviewDecision} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200 dark:border-slate-700 text-sm">
          <span className="text-slate-500">
            {t.inventory.page(page + 1, pageCount)}
          </span>
          <div className="flex gap-1">
            <button
              type="button"
              disabled={page === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="px-2 py-1 rounded border border-slate-300 dark:border-slate-600 disabled:opacity-40"
            >
              {t.inventory.previous}
            </button>
            <button
              type="button"
              disabled={page + 1 >= pageCount}
              onClick={() => setPage((p) => p + 1)}
              className="px-2 py-1 rounded border border-slate-300 dark:border-slate-600 disabled:opacity-40"
            >
              {t.inventory.next}
            </button>
          </div>
        </div>
      </div>

      {detail && (
        <div className="fixed inset-0 z-50 bg-black/40 flex justify-end" onClick={() => setDetail(null)}>
          <div
            className="w-full max-w-lg h-full overflow-y-auto bg-white dark:bg-slate-900 p-6 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-semibold break-all">{detail.url}</h2>
            <KillBadge score={detail.killConfidence} band={detail.killBand} />
            <p className="text-sm text-slate-600 dark:text-slate-300">{detail.killReason}</p>
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <dt className="text-slate-500">{t.inventory.detail.gscClicks}</dt>
              <dd>{detail.gscClicks}</dd>
              <dt className="text-slate-500">{t.inventory.detail.gscImpressions}</dt>
              <dd>{detail.gscImpressions}</dd>
              <dt className="text-slate-500">{t.inventory.detail.adobeVisits}</dt>
              <dd>{detail.aaVisits}</dd>
              <dt className="text-slate-500">{t.inventory.detail.leads}</dt>
              <dd>{detail.aaFormSuccess}</dd>
              <dt className="text-slate-500">{t.inventory.detail.segments}</dt>
              <dd>{detail.aaSegments.join(", ") || "—"}</dd>
              <dt className="text-slate-500">{t.inventory.detail.timeSpent}</dt>
              <dd>
                {detail.aaTimeSpentHasData
                  ? t.inventory.detail.timeSpentValue(
                      detail.aaTimeSpentVisits.toLocaleString(t.displayLocale),
                      Math.round(detail.aaTimeSpentShortPct),
                      Math.round(detail.aaTimeSpentEngagedPct)
                    )
                  : "—"}
              </dd>
              <dt className="text-slate-500">{t.inventory.detail.gating}</dt>
              <dd>
                {detail.gatingHasData
                  ? `${detail.gatingIsGated ? t.inventory.detail.gated : t.inventory.detail.open}${detail.gatingRoles.length ? ` · ${detail.gatingRoles.join(", ")}` : ""}`
                  : "—"}
              </dd>
              {detail.gatingPageTitle ? (
                <>
                  <dt className="text-slate-500">{t.inventory.detail.pageTitle}</dt>
                  <dd>{detail.gatingPageTitle}</dd>
                </>
              ) : null}
              <dt className="text-slate-500">{t.inventory.detail.status}</dt>
              <dd>
                <CleanupStatusBadge killBand={detail.killBand} />
              </dd>
            </dl>
            <div>
              <div className="text-xs font-medium text-slate-500 mb-1">{t.inventory.detail.focusKeywords}</div>
              <p className="text-sm">{detail.focusKeywords.join(", ") || "—"}</p>
            </div>
            {(detail.area || detail.ownerEmail || detail.ownerName || detail.businessContactEmail || detail.reviewDecision) && (
              <div className="border-t border-slate-200 dark:border-slate-700 pt-3">
                <div className="text-xs font-medium text-slate-500 mb-2">{t.inventory.detail.review}</div>
                <dl className="grid grid-cols-2 gap-2 text-sm">
                  {(
                    [
                      [t.inventory.detail.decision, formatReviewDecision(detail.reviewDecision)],
                      [t.inventory.detail.recommendation, formatRecommendation(detail.reviewRecommendation)],
                      [t.inventory.detail.rationale, detail.reviewRationale],
                      [t.inventory.detail.redirect, detail.reviewRedirect],
                      [t.inventory.detail.todo, detail.reviewTodo],
                      [t.inventory.detail.comment, detail.reviewComment],
                      [t.inventory.detail.area, detail.area],
                      [t.inventory.detail.owner, detail.ownerEmail ?? detail.ownerName],
                      [t.inventory.detail.businessContact, detail.businessContactEmail],
                      [
                        t.inventory.detail.source,
                        detail.reviewSource
                          ? `${detail.reviewSource}${detail.reviewUpdatedAt ? ` · ${new Date(detail.reviewUpdatedAt).toLocaleDateString(t.displayLocale)}` : ""}`
                          : null,
                      ],
                    ] as Array<[string, string | null]>
                  )
                    .filter(([, value]) => value)
                    .map(([label, value]) => (
                      <div key={label} className="contents">
                        <dt className="text-slate-500">{label}</dt>
                        <dd className="break-all">{value}</dd>
                      </div>
                    ))}
                </dl>
              </div>
            )}
            <button
              type="button"
              onClick={() => setDetail(null)}
              className="mt-4 px-3 py-1.5 text-sm rounded-lg border border-slate-300 dark:border-slate-600"
            >
              {t.inventory.detail.close}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
