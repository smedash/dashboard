"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useMessages } from "@/i18n/I18nProvider";
import { seoHelperVaGapsMessages } from "@/i18n/messages/seo-helper-va-gaps";
import { apiFetch, Spinner } from "@/components/keyword-mapping/ui";
import type { VaGapItemDto, VaGapSetDto } from "@/lib/va-gaps";

interface Props {
  highlightId: string | null;
  refreshKey: number;
  onCountChange: (count: number) => void;
}

export function VaGapsSavedTab({ highlightId, refreshKey, onCountChange }: Props) {
  const t = useMessages(seoHelperVaGapsMessages);
  const { intlLocale } = useLocale();
  const [sets, setSets] = useState<VaGapSetDto[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [regenerating, setRegenerating] = useState<Set<string>>(new Set());
  const [approving, setApproving] = useState<Set<string>>(new Set());
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await apiFetch<{ sets: VaGapSetDto[] }>("/api/seo-helper/va-gaps");
      setSets(data.sets);
      setLoadError("");
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : t.saved.loadFailed);
    }
  }, [t.saved.loadFailed]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  useEffect(() => {
    if (sets) onCountChange(sets.length);
  }, [sets, onCountChange]);

  useEffect(() => {
    if (highlightId) setExpanded((prev) => new Set(prev).add(highlightId));
  }, [highlightId]);

  const toggle = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const copy = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((k) => (k === key ? null : k)), 2000);
  };

  const updateItem = (itemId: string, patch: Partial<VaGapItemDto>) =>
    setSets((prev) =>
      prev?.map((s) => ({ ...s, items: s.items.map((i) => (i.id === itemId ? { ...i, ...patch } : i)) })) ?? null
    );

  const setApproval = async (itemId: string, approved: boolean) => {
    setActionError("");
    setApproving((prev) => new Set(prev).add(itemId));
    try {
      const res = await apiFetch<{ approvedAt: string | null; approvedByName: string | null }>(
        `/api/seo-helper/va-gaps/items/${itemId}`,
        { method: "PATCH", body: JSON.stringify({ approved }) }
      );
      updateItem(itemId, res);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : t.saved.actionFailed);
    } finally {
      setApproving((prev) => {
        const next = new Set(prev);
        next.delete(itemId);
        return next;
      });
    }
  };

  const regenerate = async (item: VaGapItemDto) => {
    if (item.approvedAt && !window.confirm(t.saved.regenerateApprovedConfirm)) return;
    const itemId = item.id;
    setActionError("");
    setRegenerating((prev) => new Set(prev).add(itemId));
    try {
      const { answer } = await apiFetch<{ answer: string }>(`/api/seo-helper/va-gaps/items/${itemId}/answer`, {
        method: "POST",
      });
      updateItem(itemId, { answer, answerError: null, approvedAt: null, approvedByName: null });
    } catch (e) {
      setActionError(e instanceof Error ? e.message : t.saved.actionFailed);
    } finally {
      setRegenerating((prev) => {
        const next = new Set(prev);
        next.delete(itemId);
        return next;
      });
    }
  };

  const remove = async (set: VaGapSetDto) => {
    if (!window.confirm(t.saved.deleteConfirm(set.keyword))) return;
    setActionError("");
    try {
      await apiFetch(`/api/seo-helper/va-gaps/${set.id}`, { method: "DELETE" });
      setSets((prev) => prev?.filter((s) => s.id !== set.id) ?? null);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : t.saved.actionFailed);
    }
  };

  const scopeLabel = (set: VaGapSetDto) => (set.checkMode === "site" ? t.saved.scopeSite(set.scope) : set.scope);

  const setAsText = (set: VaGapSetDto) =>
    [
      `${set.keyword} – ${scopeLabel(set)}`,
      ...set.items.map((i, idx) => `${idx + 1}. ${i.question}${i.url ? `\nURL: ${i.url}` : ""}\n\n${i.answer ?? ""}`),
    ].join("\n\n");

  if (loadError) {
    return (
      <div className="p-4 bg-red-50 dark:bg-red-900/20 rounded-xl border border-red-200 dark:border-red-800">
        <p className="text-sm text-red-600 dark:text-red-400">{loadError}</p>
      </div>
    );
  }

  if (!sets) {
    return (
      <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400 p-6">
        <Spinner /> {t.saved.loading}
      </div>
    );
  }

  if (sets.length === 0) {
    return (
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-12 text-center">
        <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-2">{t.saved.emptyTitle}</h3>
        <p className="text-slate-500 dark:text-slate-400 max-w-md mx-auto">{t.saved.emptyText}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {actionError && (
        <div className="p-4 bg-red-50 dark:bg-red-900/20 rounded-xl border border-red-200 dark:border-red-800">
          <p className="text-sm text-red-600 dark:text-red-400">{actionError}</p>
        </div>
      )}

      {sets.map((set) => {
        const isOpen = expanded.has(set.id);
        const missing = set.items.filter((i) => i.status === "missing").length;
        const partial = set.items.length - missing;
        const approvedCount = set.items.filter((i) => i.approvedAt).length;
        return (
          <div
            key={set.id}
            className={`bg-white dark:bg-slate-800 rounded-2xl border overflow-hidden ${
              set.id === highlightId ? "border-fuchsia-400 dark:border-fuchsia-600" : "border-slate-200 dark:border-slate-700"
            }`}
          >
            <div className="flex items-start gap-4 p-5">
              <button type="button" onClick={() => toggle(set.id)} className="flex-1 min-w-0 text-left">
                <div className="flex items-center gap-2 flex-wrap">
                  <svg
                    className={`w-4 h-4 text-slate-400 transition-transform ${isOpen ? "rotate-90" : ""}`}
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                  <h3 className="font-semibold text-slate-900 dark:text-white">{set.keyword}</h3>
                  {set.id === highlightId && (
                    <span className="px-2 py-0.5 text-xs font-medium bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-900/50 dark:text-fuchsia-300 rounded-full">
                      {t.saved.newBadge}
                    </span>
                  )}
                  <span
                    className={`px-2 py-0.5 rounded text-xs font-medium text-white ${
                      set.coverage >= 70 ? "bg-green-600" : set.coverage >= 40 ? "bg-amber-500" : "bg-red-500"
                    }`}
                  >
                    {t.saved.coverage(set.coverage)}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-xs font-medium ${
                      approvedCount === set.items.length
                        ? "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300"
                        : "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300"
                    }`}
                  >
                    {t.saved.approvedCount(approvedCount, set.items.length)}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 ml-6 break-all">
                  {new Date(set.createdAt).toLocaleString(intlLocale)} · {scopeLabel(set)} · {t.saved.counts(missing, partial)}
                </p>
              </button>
              <div className="flex items-center gap-2 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => copy(`set-${set.id}`, setAsText(set))}
                  className="px-3 py-1.5 text-sm rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors"
                >
                  {copiedKey === `set-${set.id}` ? t.saved.copied : t.saved.copyAll}
                </button>
                <button
                  type="button"
                  onClick={() => remove(set)}
                  className="px-3 py-1.5 text-sm rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                >
                  {t.saved.delete}
                </button>
              </div>
            </div>

            {isOpen && (
              <div className="border-t border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-700">
                {set.items.map((item, idx) => (
                  <div key={item.id} className="p-5 space-y-3">
                    <div className="flex items-start gap-3">
                      <span className="flex-shrink-0 w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-700 flex items-center justify-center text-xs font-semibold text-slate-600 dark:text-slate-300">
                        {idx + 1}
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-slate-900 dark:text-white">{item.question}</p>
                        <div className="flex items-center gap-2 mt-1 flex-wrap text-xs">
                          <span
                            className={`px-2 py-0.5 rounded font-medium text-white ${
                              item.status === "missing" ? "bg-red-500" : "bg-amber-500"
                            }`}
                          >
                            {t.status[item.status]}
                          </span>
                          {item.searchIntent && (
                            <span className="px-2 py-0.5 rounded font-medium bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                              {t.intents[item.searchIntent] ?? item.searchIntent}
                            </span>
                          )}
                          {item.url && (
                            <a
                              href={item.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-teal-700 dark:text-teal-300 hover:underline break-all"
                            >
                              {item.url}
                            </a>
                          )}
                        </div>
                      </div>
                    </div>

                    {item.status === "partial" && item.evidence && (
                      <div className="ml-10 p-2 bg-slate-50 dark:bg-slate-700/50 rounded-lg">
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-0.5">{t.saved.existing}</p>
                        <p className="text-xs text-slate-600 dark:text-slate-400 italic">&quot;{item.evidence}&quot;</p>
                      </div>
                    )}

                    <div
                      className={`ml-10 rounded-xl border p-4 ${
                        item.approvedAt
                          ? "border-green-200 dark:border-green-900 bg-green-50/50 dark:bg-green-900/10"
                          : "border-fuchsia-200 dark:border-fuchsia-900 bg-fuchsia-50/50 dark:bg-fuchsia-900/10"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold uppercase tracking-wide text-fuchsia-700 dark:text-fuchsia-300">
                            {t.saved.answer}
                          </span>
                          {item.answer && (
                            <span
                              className={`px-2 py-0.5 rounded text-xs font-medium ${
                                item.approvedAt
                                  ? "bg-green-600 text-white"
                                  : "bg-slate-200 text-slate-700 dark:bg-slate-600 dark:text-slate-200"
                              }`}
                            >
                              {item.approvedAt ? t.saved.reviewApproved : t.saved.reviewOpen}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          {item.answer && !item.approvedAt && (
                            <button
                              type="button"
                              onClick={() => setApproval(item.id, true)}
                              disabled={approving.has(item.id) || regenerating.has(item.id)}
                              title={t.saved.approveHint}
                              className="flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md text-white bg-green-600 hover:bg-green-700 dark:bg-green-500 dark:hover:bg-green-600 disabled:opacity-50 transition-colors"
                            >
                              {approving.has(item.id) ? (
                                <Spinner className="w-3 h-3" />
                              ) : (
                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                                </svg>
                              )}
                              {t.saved.approve}
                            </button>
                          )}
                          {item.approvedAt && (
                            <button
                              type="button"
                              onClick={() => setApproval(item.id, false)}
                              disabled={approving.has(item.id)}
                              className="flex items-center gap-1 px-2 py-1 text-xs rounded-md text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 disabled:opacity-50 transition-colors"
                            >
                              {approving.has(item.id) && <Spinner className="w-3 h-3" />}
                              {t.saved.unapprove}
                            </button>
                          )}
                          {item.answer && (
                            <button
                              type="button"
                              onClick={() => copy(item.id, item.answer ?? "")}
                              className="px-2 py-1 text-xs rounded-md text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 transition-colors"
                            >
                              {copiedKey === item.id ? t.saved.copied : t.saved.copyAnswer}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => regenerate(item)}
                            disabled={regenerating.has(item.id) || approving.has(item.id)}
                            className="flex items-center gap-1 px-2 py-1 text-xs rounded-md text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 disabled:opacity-50 transition-colors"
                          >
                            {regenerating.has(item.id) && <Spinner className="w-3 h-3" />}
                            {regenerating.has(item.id) ? t.saved.regenerating : t.saved.regenerate}
                          </button>
                        </div>
                      </div>
                      {item.answer ? (
                        <p className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-line leading-relaxed">{item.answer}</p>
                      ) : (
                        <p className="text-sm text-red-600 dark:text-red-400">{t.saved.answerFailed(item.answerError ?? "–")}</p>
                      )}
                      {item.approvedAt && (
                        <p className="mt-3 text-xs text-green-700 dark:text-green-400">
                          {t.saved.approvedBy(item.approvedByName, new Date(item.approvedAt).toLocaleString(intlLocale))}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
