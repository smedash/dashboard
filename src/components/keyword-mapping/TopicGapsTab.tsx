"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useMessages } from "@/i18n/I18nProvider";
import { seoHelperKeywordMappingMessages } from "@/i18n/messages/seo-helper-keyword-mapping";
import { downloadExcel } from "@/lib/excel-export";
import { SEARCH_INTENTS, type ProjectTopicGap, type ProjectTopicGapsResponse, type TopicRelevanceTier } from "@/lib/keyword-map/shared";
import { BrandExclusionButton } from "./BrandExclusionButton";
import { TopicBlocklistButton } from "./TopicBlocklistButton";
import { TopicSuggestionsModal } from "./TopicSuggestionsModal";
import { Notice, Spinner, apiFetch, buttonDanger, buttonSecondary, formatNumber, inputClass, today } from "./ui";

const PAGE_SIZE = 50;
const RESEARCH_BATCH = 3;
/** Liste nach so vielen Recherche-Batches neu laden, damit Suchvolumen schrittweise erscheinen */
const RESEARCH_RELOAD_EVERY = 5;
const filterClass = inputClass.replace(/\bw-full\b/, "").trim();

type SortKey = "priority" | "topicSv" | "clusterSv" | "urls" | "topic";
type RelevanceFilter = "" | "40" | "60" | "80" | "offtopic";

const TIER_CLASS: Record<TopicRelevanceTier, string> = {
  core: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300",
  adjacent: "bg-teal-50 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300",
  peripheral: "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
  offtopic: "bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300",
};

const INTENT_CLASS: Record<string, string> = {
  informational: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300",
  navigational: "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300",
  commercial: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
  transactional: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300",
};

function shortUrl(url: string) {
  return url.replace(/^https?:\/\/[^/]+/, "") || url;
}

function csvCell(value: string) {
  return /[";\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function TopicGapsTab({
  projectId,
  projectName,
  editable,
  onOpenUrl,
  onAnalysesChanged,
}: {
  projectId: string;
  projectName: string;
  editable: boolean;
  onOpenUrl: (urlId: string) => void;
  onAnalysesChanged?: () => void;
}) {
  const t = useMessages(seoHelperKeywordMappingMessages);
  const { intlLocale } = useLocale();
  const [data, setData] = useState<ProjectTopicGapsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [urlFilter, setUrlFilter] = useState("");
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [relevanceFilter, setRelevanceFilter] = useState<RelevanceFilter>("");
  const [intentFilter, setIntentFilter] = useState("");
  const [sort, setSort] = useState<SortKey>("priority");
  const [page, setPage] = useState(0);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [suggestFor, setSuggestFor] = useState<ProjectTopicGap | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await apiFetch<ProjectTopicGapsResponse>(`/api/seo-helper/keyword-mapping/projects/${projectId}/topic-gaps`));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.errorGeneric);
    }
  }, [projectId, t.errorGeneric]);

  useEffect(() => {
    void load();
  }, [load]);

  const [progress, setProgress] = useState<{ phase: "research" | "volume" | "intent" | "relevance"; done: number; total: number } | null>(null);
  const [failures, setFailures] = useState<{ research: number; volume: number; lastError?: string } | null>(null);
  const [intentFailures, setIntentFailures] = useState<{ count: number; lastError?: string } | null>(null);
  const [relevanceFailures, setRelevanceFailures] = useState<{ count: number; lastError?: string } | null>(null);
  const fetchStarted = useRef(false);
  const unmounted = useRef(false);
  useEffect(() => {
    unmounted.current = false;
    return () => {
      unmounted.current = true;
    };
  }, []);

  // Fehlende Werte einmal pro Tab-Aufruf nachladen: erst SEOSpark-Recherchen der Fokus-Keywords, dann Topic-Suchvolumen, Search Intent und Kernnähe
  useEffect(() => {
    if (!data || !editable || fetchStarted.current) return;
    const pending = data.unresearched;
    const volumeMissing = data.topicSvMissing ?? 0;
    const intentMissing = data.intentMissing;
    const relevanceMissing = data.relevanceMissing;
    if (pending.length === 0 && volumeMissing === 0 && intentMissing === 0 && relevanceMissing === 0) return;
    fetchStarted.current = true;
    void (async () => {
      const failed = { research: 0, volume: 0, lastError: undefined as string | undefined };

      for (let i = 0; i < pending.length && !unmounted.current; i += RESEARCH_BATCH) {
        setProgress({ phase: "research", done: i, total: pending.length });
        try {
          const res = await apiFetch<{ results: Record<string, { status: string; error?: string }> }>(
            `/api/seo-helper/keyword-mapping/projects/${projectId}/keyword-research`,
            { method: "POST", body: JSON.stringify({ keywords: pending.slice(i, i + RESEARCH_BATCH) }) }
          );
          for (const r of Object.values(res.results)) {
            if (r.status === "error") {
              failed.research++;
              failed.lastError = r.error;
            }
          }
        } catch (e) {
          failed.research += Math.min(RESEARCH_BATCH, pending.length - i);
          failed.lastError = e instanceof Error ? e.message : t.errorGeneric;
        }
        if ((i / RESEARCH_BATCH) % RESEARCH_RELOAD_EVERY === RESEARCH_RELOAD_EVERY - 1) await load();
      }

      let done = 0;
      let remaining = volumeMissing;
      while (remaining > 0 && !unmounted.current) {
        setProgress({ phase: "volume", done, total: volumeMissing });
        try {
          const res = await apiFetch<{ fetched: number; failed: number; remaining: number }>(
            `/api/seo-helper/keyword-mapping/projects/${projectId}/topic-volume`,
            { method: "POST" }
          );
          done += res.fetched;
          failed.volume += res.failed;
          if (res.fetched === 0) break;
          remaining = res.remaining;
        } catch (e) {
          failed.volume += remaining;
          failed.lastError = e instanceof Error ? e.message : t.errorGeneric;
          break;
        }
        await load();
      }

      const intentFailed = { count: 0, lastError: undefined as string | undefined };
      let classified = 0;
      let unclassified = intentMissing;
      while (unclassified > 0 && !unmounted.current) {
        setProgress({ phase: "intent", done: classified, total: intentMissing });
        try {
          const res = await apiFetch<{ fetched: number; failed: number; remaining: number }>(
            `/api/seo-helper/keyword-mapping/projects/${projectId}/topic-intent`,
            { method: "POST" }
          );
          classified += res.fetched;
          intentFailed.count = res.failed;
          if (res.fetched === 0) break;
          unclassified = res.remaining;
        } catch (e) {
          intentFailed.count = unclassified;
          intentFailed.lastError = e instanceof Error ? e.message : t.errorGeneric;
          break;
        }
        await load();
      }

      const relevanceFailed = { count: 0, lastError: undefined as string | undefined };
      let rated = 0;
      let unrated = relevanceMissing;
      while (unrated > 0 && !unmounted.current) {
        setProgress({ phase: "relevance", done: rated, total: relevanceMissing });
        try {
          const res = await apiFetch<{ fetched: number; failed: number; remaining: number; lastError?: string }>(
            `/api/seo-helper/keyword-mapping/projects/${projectId}/topic-relevance`,
            { method: "POST" }
          );
          rated += res.fetched;
          relevanceFailed.count += res.failed;
          if (res.lastError) relevanceFailed.lastError = res.lastError;
          if (res.fetched === 0) break;
          unrated = res.remaining;
        } catch (e) {
          relevanceFailed.count += unrated;
          relevanceFailed.lastError = e instanceof Error ? e.message : t.errorGeneric;
          break;
        }
        await load();
      }

      if (unmounted.current) return;
      await load();
      setProgress(null);
      setFailures(failed.research > 0 || failed.volume > 0 ? failed : null);
      setIntentFailures(intentFailed.count > 0 ? intentFailed : null);
      setRelevanceFailures(relevanceFailed.count > 0 ? relevanceFailed : null);
    })();
  }, [data, editable, projectId, load, t.errorGeneric]);

  const urlOptions = useMemo(() => {
    const byId = new Map<string, string>();
    for (const g of data?.gaps ?? []) for (const o of g.occurrences) byId.set(o.urlId, o.url);
    return [...byId.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [data]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = (data?.gaps ?? []).filter((g) => {
      if (urlFilter && !g.occurrences.some((o) => o.urlId === urlFilter)) return false;
      if (onlyOpen && g.occurrences.some((o) => o.editorialArticleId)) return false;
      if (relevanceFilter === "offtopic" && g.tier !== "offtopic") return false;
      if (relevanceFilter && relevanceFilter !== "offtopic" && (g.relevance === null || g.relevance < Number(relevanceFilter))) return false;
      if (intentFilter && g.intent?.label !== intentFilter) return false;
      if (q) {
        const hay = [g.topic, ...g.occurrences.flatMap((o) => [o.url, o.focusKeyword, ...o.path])].join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    if (sort === "topic") return [...list].sort((a, b) => a.topic.localeCompare(b.topic));
    if (sort === "clusterSv") return [...list].sort((a, b) => b.clusterSv - a.clusterSv || (b.topicSv ?? -1) - (a.topicSv ?? -1));
    if (sort === "urls") return [...list].sort((a, b) => b.occurrences.length - a.occurrences.length || (b.topicSv ?? -1) - (a.topicSv ?? -1));
    if (sort === "topicSv") return [...list].sort((a, b) => (b.topicSv ?? -1) - (a.topicSv ?? -1) || b.clusterSv - a.clusterSv);
    return list;
  }, [data, search, urlFilter, onlyOpen, relevanceFilter, intentFilter, sort]);

  useEffect(() => setPage(0), [search, urlFilter, onlyOpen, relevanceFilter, intentFilter, sort]);

  const pageRows = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const occurrenceCount = filtered.reduce((sum, g) => sum + g.occurrences.length, 0);

  const toggle = (key: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState(false);
  const checkedGaps = useMemo(() => (data?.gaps ?? []).filter((g) => checked.has(g.key)), [data, checked]);
  const allFilteredChecked = filtered.length > 0 && filtered.every((g) => checked.has(g.key));
  const columnCount = editable ? 9 : 8;
  const intentLabel = (label: string) => t.gapsTab.intent.labels[label] ?? label;
  const intentTitle = (intent: NonNullable<ProjectTopicGap["intent"]>) =>
    [
      `${t.gapsTab.intent.probability}: ${Math.round(intent.probability * 100)} %`,
      ...(intent.secondary.length > 0
        ? [`${t.gapsTab.intent.secondary}: ${intent.secondary.map((s) => `${intentLabel(s.label)} (${Math.round(s.probability * 100)} %)`).join(", ")}`]
        : []),
    ].join("\n");
  const filteredOfftopic = filtered.filter((g) => g.tier === "offtopic");

  const setRowChecked = (key: string, value: boolean) =>
    setChecked((prev) => {
      const next = new Set(prev);
      if (value) next.add(key);
      else next.delete(key);
      return next;
    });

  const toggleAllFiltered = (value: boolean) =>
    setChecked((prev) => {
      const next = new Set(prev);
      for (const g of filtered) {
        if (value) next.add(g.key);
        else next.delete(g.key);
      }
      return next;
    });

  const deleteChecked = async () => {
    const topics = checkedGaps.map((g) => g.topic);
    if (topics.length === 0 || !confirm(t.gapsTab.block.confirm(topics.length))) return;
    setDeleting(true);
    setError(null);
    try {
      await apiFetch(`/api/seo-helper/keyword-mapping/projects/${projectId}/topic-blocklist`, {
        method: "POST",
        body: JSON.stringify({ topics }),
      });
      setChecked(new Set());
      setNotice(t.gapsTab.block.deleted(topics.length));
      await load();
      onAnalysesChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : t.errorGeneric);
    } finally {
      setDeleting(false);
    }
  };

  const selectOfftopic = () =>
    setChecked((prev) => {
      const next = new Set(prev);
      for (const g of filteredOfftopic) next.add(g.key);
      return next;
    });

  const [rescoring, setRescoring] = useState(false);
  const rescore = async () => {
    if (!confirm(t.gapsTab.relevance.rescoreConfirm)) return;
    setRescoring(true);
    setError(null);
    try {
      await apiFetch(`/api/seo-helper/keyword-mapping/projects/${projectId}/topic-relevance`, { method: "DELETE" });
      setRelevanceFailures(null);
      fetchStarted.current = false;
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : t.errorGeneric);
    } finally {
      setRescoring(false);
    }
  };

  const markArticle = (gapKey: string, articleId: string) =>
    setData((prev) =>
      prev && {
        ...prev,
        gaps: prev.gaps.map((g) =>
          g.key === gapKey && !g.occurrences[0].editorialArticleId
            ? { ...g, occurrences: g.occurrences.map((o, i) => (i === 0 ? { ...o, editorialArticleId: articleId } : o)) }
            : g
        ),
      }
    );

  const exportFileBase = `topic-gaps-${projectName.replace(/[^\w-]+/g, "-").toLowerCase()}`;

  const buildExportTable = () => {
    const header = [
      t.gapsTab.topic,
      t.gapsTab.path,
      t.gapsTab.relevance.column,
      t.gapsTab.relevance.tier,
      t.gapsTab.relevance.reason,
      t.gapsTab.intent.column,
      t.gapsTab.topicSv,
      t.gapsTab.clusterSv,
      t.gapsTab.urlCount,
      t.fields.url,
      t.fields.focusKeyword,
      t.gapsTab.focusSv,
      t.gapsTab.reason,
      t.gapsTab.editorial,
    ];
    const rows: (string | number)[][] = filtered.flatMap((g) =>
      g.occurrences.map((o) => [
        g.topic,
        o.path.join(" > "),
        g.relevance ?? "",
        g.tier ? t.gapsTab.relevance.tiers[g.tier] : "",
        g.relevanceReason ?? "",
        g.intent ? intentLabel(g.intent.label) : "",
        g.topicSv ?? "",
        g.clusterSv,
        g.occurrences.length,
        o.url,
        o.focusKeyword,
        o.focusClusterSv ?? "",
        o.reason,
        o.editorialArticleId ? "x" : "",
      ])
    );
    return { header, rows };
  };

  const exportCsv = () => {
    const { header, rows } = buildExportTable();
    const lines = rows.map((row) => row.map((cell) => csvCell(String(cell))).join(";"));
    const blob = new Blob([`\uFEFF${[header.join(";"), ...lines].join("\n")}`], { type: "text/csv;charset=utf-8" });
    const href = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = href;
    a.download = `${exportFileBase}.csv`;
    a.click();
    URL.revokeObjectURL(href);
  };

  const exportXlsx = () => {
    const { header, rows } = buildExportTable();
    downloadExcel(`${exportFileBase}.xlsx`, [
      {
        name: "Topic Gaps",
        rows: rows.map((row) => Object.fromEntries(row.map((cell, i) => [`c${i}`, cell]))),
        headerOverrides: header,
        columnWidths: [30, 40, 10, 14, 40, 16, 12, 12, 10, 50, 28, 12, 40, 10],
      },
    ]).catch((err) => setError(err instanceof Error ? err.message : String(err)));
  };

  if (!data) {
    return error ? (
      <Notice kind="error">{error}</Notice>
    ) : (
      <div className="flex items-center gap-2 text-slate-500">
        <Spinner /> {t.loading}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Notice kind="info">
        {t.gapsTab.intro}
        <span className="block mt-1 text-xs opacity-80">{t.gapsTab.analyzed(data.stats.analyzed, data.stats.urls)}</span>
      </Notice>
      {data.stats.unchecked > 0 && <Notice kind="warning">{t.gapsTab.unchecked(data.stats.unchecked)}</Notice>}
      {error && <Notice kind="error">{error}</Notice>}
      {notice && <Notice kind="success">{notice}</Notice>}
      {progress && (
        <Notice kind="info">
          <span className="flex items-center gap-2">
            <Spinner />
            {progress.phase === "research"
              ? t.gapsTab.researchRunning(progress.done, progress.total)
              : progress.phase === "volume"
                ? t.gapsTab.volumeRunning(progress.done, progress.total)
                : progress.phase === "intent"
                  ? t.gapsTab.intent.running(progress.done, progress.total)
                  : t.gapsTab.relevance.running(progress.done, progress.total)}
          </span>
        </Notice>
      )}
      {failures && <Notice kind="warning">{t.gapsTab.fetchFailed(failures.research, failures.volume, failures.lastError)}</Notice>}
      {intentFailures && <Notice kind="warning">{t.gapsTab.intent.failed(intentFailures.count, intentFailures.lastError)}</Notice>}
      {relevanceFailures && <Notice kind="warning">{t.gapsTab.relevance.failed(relevanceFailures.count, relevanceFailures.lastError)}</Notice>}
      {!editable && data.intentMissing > 0 && <Notice kind="info">{t.gapsTab.intent.missingReadOnly(data.intentMissing)}</Notice>}
      {!editable && data.relevanceMissing > 0 && <Notice kind="info">{t.gapsTab.relevance.missingReadOnly(data.relevanceMissing)}</Notice>}
      {!editable && (data.unresearched.length > 0 || (data.topicSvMissing ?? 0) > 0) && (
        <Notice kind="info">{t.gapsTab.svMissingReadOnly(data.unresearched.length, data.topicSvMissing ?? 0)}</Notice>
      )}

      <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            className={`${filterClass} flex-1 min-w-[12rem]`}
            placeholder={t.gapsTab.search}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select className={`${filterClass} max-w-[20rem]`} value={urlFilter} onChange={(e) => setUrlFilter(e.target.value)}>
            <option value="">
              {t.fields.url}: {t.table.filterAll}
            </option>
            {urlOptions.map(([id, url]) => (
              <option key={id} value={id}>
                {shortUrl(url)}
              </option>
            ))}
          </select>
          <select
            className={`${filterClass} max-w-[12rem]`}
            value={relevanceFilter}
            title={t.gapsTab.relevance.columnHint}
            onChange={(e) => setRelevanceFilter(e.target.value as RelevanceFilter)}
          >
            <option value="">{t.gapsTab.relevance.filterAll}</option>
            {[40, 60, 80].map((min) => (
              <option key={min} value={String(min)}>
                {t.gapsTab.relevance.filterMin(min)}
              </option>
            ))}
            <option value="offtopic">{t.gapsTab.relevance.filterOfftopic}</option>
          </select>
          <select className={`${filterClass} max-w-[13rem]`} value={intentFilter} onChange={(e) => setIntentFilter(e.target.value)}>
            <option value="">{t.gapsTab.intent.filterAll}</option>
            {SEARCH_INTENTS.map((intent) => (
              <option key={intent} value={intent}>
                {intentLabel(intent)}
              </option>
            ))}
          </select>
          <select className={`${filterClass} max-w-[13rem]`} value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
            <option value="priority">{t.gapsTab.sortPriority}</option>
            <option value="topicSv">{t.gapsTab.sortTopicSv}</option>
            <option value="clusterSv">{t.gapsTab.sortClusterSv}</option>
            <option value="urls">{t.gapsTab.sortUrls}</option>
            <option value="topic">{t.gapsTab.sortTopic}</option>
          </select>
          <label className="flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-300 px-1 whitespace-nowrap">
            <input type="checkbox" checked={onlyOpen} onChange={(e) => setOnlyOpen(e.target.checked)} />
            {t.gapsTab.onlyWithoutArticle}
          </label>
          <button className={buttonSecondary} disabled={filtered.length === 0} onClick={exportCsv}>
            {t.gapsTab.exportCsv}
          </button>
          <button className={buttonSecondary} disabled={filtered.length === 0} onClick={exportXlsx}>
            {t.gapsTab.exportXlsx}
          </button>
          {editable && (
            <>
              <button
                className={buttonSecondary}
                disabled={filteredOfftopic.length === 0}
                title={t.gapsTab.relevance.selectOfftopicHint}
                onClick={selectOfftopic}
              >
                {t.gapsTab.relevance.selectOfftopic} ({filteredOfftopic.length})
              </button>
              <button
                className={buttonSecondary}
                disabled={rescoring || progress !== null || data.gaps.length === 0}
                title={t.gapsTab.relevance.rescoreHint}
                onClick={() => void rescore()}
              >
                {rescoring && <Spinner />}
                {t.gapsTab.relevance.rescore}
              </button>
            </>
          )}
          <BrandExclusionButton
            editable={editable}
            onSaved={(text) => {
              setNotice(text);
              void load();
              onAnalysesChanged?.();
            }}
          />
          <TopicBlocklistButton
            projectId={projectId}
            editable={editable}
            onRestored={(text) => {
              setNotice(text);
              void load();
              onAnalysesChanged?.();
            }}
          />
        </div>
        {editable && checkedGaps.length > 0 && (
          <div className="flex items-center gap-3 mt-3 pt-3 border-t border-slate-100 dark:border-slate-700 text-sm">
            <span className="text-slate-600 dark:text-slate-300">{t.gapsTab.block.selected(checkedGaps.length)}</span>
            <button className={buttonDanger} disabled={deleting} title={t.gapsTab.block.deleteHint} onClick={() => void deleteChecked()}>
              {deleting && <Spinner />}
              {t.gapsTab.block.delete(checkedGaps.length)}
            </button>
          </div>
        )}
      </div>

      <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-900/40 text-xs text-slate-500 dark:text-slate-400">
              <tr className="border-b border-slate-200 dark:border-slate-700">
                {editable && (
                  <th className="pl-3 py-2 w-6">
                    <input
                      type="checkbox"
                      title={t.gapsTab.block.selectAll}
                      checked={allFilteredChecked}
                      disabled={filtered.length === 0}
                      onChange={(e) => toggleAllFiltered(e.target.checked)}
                    />
                  </th>
                )}
                <th className="px-3 py-2 text-left font-medium">{t.gapsTab.topic}</th>
                <th className="px-3 py-2 text-left font-medium whitespace-nowrap" title={t.gapsTab.relevance.columnHint}>
                  {t.gapsTab.relevance.column}
                </th>
                <th className="px-3 py-2 text-left font-medium whitespace-nowrap" title={t.gapsTab.intent.columnHint}>
                  {t.gapsTab.intent.column}
                </th>
                <th className="px-3 py-2 text-right font-medium whitespace-nowrap" title={t.gapsTab.topicSvHint}>
                  {t.gapsTab.topicSv}
                </th>
                <th className="px-3 py-2 text-right font-medium whitespace-nowrap" title={t.gapsTab.clusterSvHint}>
                  {t.gapsTab.clusterSv}
                </th>
                <th className="px-3 py-2 text-right font-medium whitespace-nowrap">{t.gapsTab.urlCount}</th>
                <th className="px-3 py-2 text-left font-medium">{t.gapsTab.foundAt}</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
              {pageRows.length === 0 && (
                <tr>
                  <td colSpan={columnCount} className="px-4 py-10 text-center text-slate-500">
                    {data.gaps.length === 0 ? t.gapsTab.emptyAll : t.gapsTab.empty}
                  </td>
                </tr>
              )}
              {pageRows.map((g) => {
                const isOpen = expanded.has(g.key);
                const path = g.occurrences[0].path;
                const article = g.occurrences.find((o) => o.editorialArticleId);
                return (
                  <Fragment key={g.key}>
                    <tr className={`align-top hover:bg-slate-50 dark:hover:bg-slate-700/40 ${checked.has(g.key) ? "bg-red-50/40 dark:bg-red-900/10" : ""}`}>
                      {editable && (
                        <td className="pl-3 py-2.5 w-6">
                          <input type="checkbox" checked={checked.has(g.key)} onChange={(e) => setRowChecked(g.key, e.target.checked)} />
                        </td>
                      )}
                      <td className="px-3 py-2 min-w-[16rem]">
                        <button className="text-left" onClick={() => toggle(g.key)}>
                          <span className="text-slate-400 mr-1">{isOpen ? "▾" : "▸"}</span>
                          <span className="font-medium text-slate-900 dark:text-white">{g.topic}</span>
                        </button>
                        {path.length > 0 && <div className="ml-4 text-xs text-slate-400">{path.join(" › ")}</div>}
                      </td>
                      <td className="px-3 py-2">
                        {g.relevance === null ? (
                          <span className="text-slate-300 dark:text-slate-600">–</span>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs whitespace-nowrap tabular-nums ${
                              g.tier ? TIER_CLASS[g.tier] : "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300"
                            }`}
                            title={[
                              g.relevanceReason,
                              g.similarity !== null ? `${t.gapsTab.relevance.similarity}: ${g.similarity.toFixed(3)}` : null,
                            ]
                              .filter(Boolean)
                              .join("\n")}
                          >
                            <span className="font-semibold">{g.relevance}</span>
                            {g.tier && <span>{t.gapsTab.relevance.tiers[g.tier]}</span>}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        {g.intent === null ? (
                          <span className="text-slate-300 dark:text-slate-600">–</span>
                        ) : (
                          <span
                            className={`inline-flex px-1.5 py-0.5 rounded text-xs font-medium whitespace-nowrap ${
                              INTENT_CLASS[g.intent.label] ?? "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300"
                            }`}
                            title={intentTitle(g.intent)}
                          >
                            {intentLabel(g.intent.label)}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums font-medium text-slate-900 dark:text-white">
                        {g.topicSv === null ? <span className="text-slate-300 dark:text-slate-600">–</span> : formatNumber(g.topicSv, intlLocale)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-slate-600 dark:text-slate-300">
                        {g.occurrences.every((o) => o.focusClusterSv === null) ? (
                          <span className="text-slate-300 dark:text-slate-600">–</span>
                        ) : (
                          formatNumber(g.clusterSv, intlLocale)
                        )}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-slate-700 dark:text-slate-300">{g.occurrences.length}</td>
                      <td className="px-3 py-2 max-w-[28rem]">
                        <div className="flex flex-wrap gap-1">
                          {g.occurrences.map((o) => (
                            <button
                              key={`${o.gapId}-${o.index}`}
                              onClick={() => onOpenUrl(o.urlId)}
                              title={`${o.url}\n${t.fields.focusKeyword}: ${o.focusKeyword}${
                                o.focusClusterSv !== null ? ` (${t.gapsTab.focusSv}: ${formatNumber(o.focusClusterSv, intlLocale)})` : ""
                              }`}
                              className="max-w-[16rem] truncate px-1.5 py-0.5 rounded text-xs bg-slate-100 dark:bg-slate-700 text-teal-700 dark:text-teal-300 hover:underline"
                            >
                              {shortUrl(o.url)}
                            </button>
                          ))}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right">
                        <div className="flex flex-col items-end gap-1">
                          {article && (
                            <a href="/redaktionsplan" target="_blank" rel="noreferrer" className="text-xs text-teal-600 hover:underline whitespace-nowrap">
                              ✓ {t.drawer.gapInEditorialPlan} ↗
                            </a>
                          )}
                          {editable && (
                            <button
                              className="px-2 py-0.5 rounded text-xs border whitespace-nowrap inline-flex items-center gap-1 border-slate-200 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700"
                              title={t.gapsTab.suggest.buttonHint}
                              onClick={() => setSuggestFor(g)}
                            >
                              {t.gapsTab.suggest.button}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                    {isOpen && (
                      <tr className="bg-slate-50/60 dark:bg-slate-900/30">
                        {editable && <td />}
                        <td colSpan={8} className="px-3 py-2 pl-8">
                          <ul className="space-y-1.5">
                            {g.occurrences.map((o) => (
                              <li key={`${o.gapId}-${o.index}`} className="text-xs text-slate-600 dark:text-slate-300">
                                <button onClick={() => onOpenUrl(o.urlId)} className="font-medium text-teal-700 dark:text-teal-400 hover:underline">
                                  {shortUrl(o.url)}
                                </button>
                                <span className="text-slate-400"> · {o.focusKeyword}</span>
                                <span
                                  className="ml-1.5 inline-block px-1.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 tabular-nums"
                                  title={t.gapsTab.focusSvHint}
                                >
                                  {t.gapsTab.focusSv}: {o.focusClusterSv === null ? "–" : formatNumber(o.focusClusterSv, intlLocale)}
                                </span>
                                {o.reason && <div className="mt-0.5">{o.reason}</div>}
                              </li>
                            ))}
                          </ul>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200 dark:border-slate-700 text-sm text-slate-500">
          <span>{t.gapsTab.results(formatNumber(filtered.length, intlLocale), formatNumber(occurrenceCount, intlLocale))}</span>
          {filtered.length > PAGE_SIZE && (
            <div className="flex items-center gap-2">
              <button className={buttonSecondary} disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
                ‹
              </button>
              <span>
                {page + 1} / {Math.ceil(filtered.length / PAGE_SIZE)}
              </span>
              <button className={buttonSecondary} disabled={(page + 1) * PAGE_SIZE >= filtered.length} onClick={() => setPage((p) => p + 1)}>
                ›
              </button>
            </div>
          )}
        </div>
      </div>

      {suggestFor && (
        <TopicSuggestionsModal
          projectId={projectId}
          topic={suggestFor.topic}
          occurrences={suggestFor.occurrences}
          plannedDate={today()}
          onSaved={(articleId) => markArticle(suggestFor.key, articleId)}
          onClose={() => setSuggestFor(null)}
        />
      )}
    </div>
  );
}
