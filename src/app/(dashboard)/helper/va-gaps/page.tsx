"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useLocale, useMessages } from "@/i18n/I18nProvider";
import { seoHelperVaGapsMessages } from "@/i18n/messages/seo-helper-va-gaps";
import { FaqCoverageCharts } from "@/components/seo-helper/FaqCoverageCharts";
import { VaGapsSavedTab } from "@/components/seo-helper/VaGapsSavedTab";
import type { VaGapSetDto } from "@/lib/va-gaps";

interface FAQ {
  question: string;
  searchIntent: string;
  questionType: string;
}

interface FAQCheckResult {
  question: string;
  status: "found" | "partial" | "missing";
  matchType: "exact" | "similar" | "semantic" | "none";
  evidence?: string;
  confidence: number;
  matches?: CoverageMatch[];
}

interface CoverageMatch {
  inventoryId: string;
  url: string;
  title: string | null;
  heading: string | null;
  status: "answered" | "partial";
  similarity: number;
}

interface CoverageScope {
  titleFilter: string;
  pagesMatched: number;
  pagesScanned: number;
}

interface UrlOverviewRow {
  inventoryId: string;
  url: string;
  title: string | null;
  answered: string[];
  partial: string[];
}

interface CheckSummary {
  total: number;
  found: number;
  partial: number;
  missing: number;
  coverage: number;
}

type CheckMode = "live" | "mapping" | "site";

interface ContentSource {
  type: "live" | "mapping";
  url: string;
  title: string | null;
  crawledAt: string | null;
}

export default function VAGapsPage() {
  const t = useMessages(seoHelperVaGapsMessages);
  const { locale, intlLocale } = useLocale();
  const [tab, setTab] = useState<"analysis" | "saved">("analysis");
  const [savedCount, setSavedCount] = useState<number | null>(null);
  const [savedRefreshKey, setSavedRefreshKey] = useState(0);
  const [highlightSetId, setHighlightSetId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [keyword, setKeyword] = useState("");
  const [faqs, setFaqs] = useState<FAQ[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [source, setSource] = useState<"ai" | "pattern" | "">("");
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);

  // URL Check State
  const [checkUrl, setCheckUrl] = useState("");
  const [checkMode, setCheckMode] = useState<CheckMode>("live");
  const [contentSource, setContentSource] = useState<ContentSource | null>(null);
  const [faqKeyword, setFaqKeyword] = useState("");
  const [titleFilter, setTitleFilter] = useState("");
  const [coverageScope, setCoverageScope] = useState<CoverageScope | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [checkError, setCheckError] = useState("");
  const [checkResults, setCheckResults] = useState<FAQCheckResult[]>([]);
  const [checkSummary, setCheckSummary] = useState<CheckSummary | null>(null);
  const [taskCopySuccess, setTaskCopySuccess] = useState(false);

  const handleGenerate = async () => {
    if (!keyword.trim()) return;

    setIsLoading(true);
    setError("");
    setFaqs([]);
    setSource("");
    setCheckResults([]);
    setCheckSummary(null);
    setCheckError("");

    try {
      const response = await fetch("/api/seo-helper/generate-faqs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keyword: keyword.trim(), count: 20 }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || t.errors.generationFailed);
      }

      setFaqs(data.faqs);
      setSource(data.source);
      setFaqKeyword(keyword.trim());
      setTitleFilter(keyword.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : t.errors.unknown);
    } finally {
      setIsLoading(false);
    }
  };

  const copyQuestion = (index: number) => {
    navigator.clipboard.writeText(faqs[index].question);
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  const copyAllQuestions = () => {
    const allQuestions = faqs.map((faq, i) => `${i + 1}. ${faq.question}`).join("\n");
    navigator.clipboard.writeText(allQuestions);
    setCopiedAll(true);
    setTimeout(() => setCopiedAll(false), 2000);
  };

  const checkInput = checkMode === "site" ? titleFilter : checkUrl;

  const urlOverview = useMemo(() => {
    const byUrl = new Map<string, UrlOverviewRow>();
    for (const result of checkResults) {
      for (const m of result.matches ?? []) {
        const row = byUrl.get(m.inventoryId) ?? { inventoryId: m.inventoryId, url: m.url, title: m.title, answered: [], partial: [] };
        (m.status === "answered" ? row.answered : row.partial).push(result.question);
        byUrl.set(m.inventoryId, row);
      }
    }
    return [...byUrl.values()].sort(
      (a, b) =>
        b.answered.length - a.answered.length ||
        b.partial.length - a.partial.length ||
        a.url.localeCompare(b.url)
    );
  }, [checkResults]);

  const chartUrls = useMemo(
    () =>
      urlOverview.map((row) => ({
        inventoryId: row.inventoryId,
        url: row.url,
        title: row.title,
        answered: row.answered.length,
        partial: row.partial.length,
      })),
    [urlOverview]
  );

  const intentByQuestion = useMemo(() => new Map(faqs.map((f) => [f.question, f.searchIntent])), [faqs]);

  const handleCheck = async () => {
    if (!checkInput.trim() || faqs.length === 0) return;

    setIsChecking(true);
    setCheckError("");
    setSaveError("");
    setCheckResults([]);
    setCheckSummary(null);
    setContentSource(null);
    setCoverageScope(null);

    try {
      const response =
        checkMode === "site"
          ? await fetch("/api/seo-helper/faq-coverage", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ keyword: faqKeyword, titleFilter: titleFilter.trim(), faqs }),
            })
          : await fetch("/api/seo-helper/check-faqs", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ url: checkUrl.trim(), faqs, source: checkMode }),
            });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || t.errors.checkFailed);
      }

      setCheckResults(data.results);
      setCheckSummary(data.summary);
      setContentSource(data.contentSource ?? null);
      setCoverageScope(data.scope ?? null);
    } catch (err) {
      setCheckError(err instanceof Error ? err.message : t.errors.unknown);
    } finally {
      setIsChecking(false);
    }
  };

  const handleSave = async () => {
    if (!checkSummary) return;
    const gaps = checkResults.filter((r) => r.status === "missing" || r.status === "partial");
    if (gaps.length === 0) return;

    setIsSaving(true);
    setSaveError("");
    try {
      const pageUrl = contentSource?.url ?? checkUrl.trim();
      const response = await fetch("/api/seo-helper/va-gaps", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          keyword: faqKeyword || keyword.trim(),
          scope: coverageScope ? coverageScope.titleFilter : pageUrl,
          checkMode: coverageScope ? "site" : checkMode,
          coverage: checkSummary.coverage,
          language: locale,
          items: gaps.map((r) => ({
            question: r.question,
            searchIntent: intentByQuestion.get(r.question) ?? null,
            status: r.status,
            evidence: r.evidence ?? null,
            url: r.matches?.[0]?.url ?? (coverageScope ? null : pageUrl),
          })),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || t.save.failed);

      setHighlightSetId((data.set as VaGapSetDto).id);
      setSavedRefreshKey((k) => k + 1);
      setTab("saved");
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : t.errors.unknown);
    } finally {
      setIsSaving(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "found":
        return "bg-green-600 text-white";
      case "partial":
        return "bg-amber-500 text-white";
      case "missing":
        return "bg-red-500 text-white";
      default:
        return "bg-slate-500 text-white";
    }
  };

  const getStatusLabel = (status: string) => t.status[status] ?? status;

  const getMatchTypeLabel = (matchType: string) => t.matchTypes[matchType] ?? matchType;

  const getIntentColor = (intent: string) => {
    switch (intent) {
      case "informational":
        return "bg-blue-600 text-white dark:bg-blue-500 dark:text-white";
      case "transactional":
        return "bg-green-600 text-white dark:bg-green-500 dark:text-white";
      case "navigational":
        return "bg-purple-600 text-white dark:bg-purple-500 dark:text-white";
      default:
        return "bg-slate-600 text-white dark:bg-slate-500 dark:text-white";
    }
  };

  const getIntentLabel = (intent: string) => t.intents[intent] ?? intent;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Link 
          href="/helper"
          className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
        >
          <svg className="w-5 h-5 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </Link>
        <div className="p-3 rounded-2xl bg-gradient-to-br from-fuchsia-500 to-purple-600 shadow-lg shadow-fuchsia-500/25">
          <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8.625 12a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H8.25m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H12m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0h-.375M21 12c0 4.556-4.03 8.25-9 8.25a9.764 9.764 0 01-2.555-.337A5.972 5.972 0 015.41 20.97a5.969 5.969 0 01-.474-.065 4.48 4.48 0 00.978-2.025c.09-.457-.133-.901-.467-1.226C3.93 16.178 3 14.189 3 12c0-4.556 4.03-8.25 9-8.25s9 3.694 9 8.25z" />
          </svg>
        </div>
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t.title}</h1>
          <p className="text-slate-500 dark:text-slate-400">{t.subtitle}</p>
        </div>
      </div>

      <div className="flex gap-1 border-b border-slate-200 dark:border-slate-700">
        {(["analysis", "saved"] as const).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-4 py-2 -mb-px text-sm font-medium border-b-2 ${
              tab === key
                ? "border-fuchsia-600 text-fuchsia-700 dark:text-fuchsia-300"
                : "border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-200"
            }`}
          >
            {t.tabs[key]}
            {key === "saved" && savedCount !== null && savedCount > 0 && (
              <span className="ml-2 px-1.5 py-0.5 rounded-full text-xs bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                {savedCount}
              </span>
            )}
          </button>
        ))}
      </div>

      <div className={tab === "saved" ? "" : "hidden"}>
        <VaGapsSavedTab highlightId={highlightSetId} refreshKey={savedRefreshKey} onCountChange={setSavedCount} />
      </div>

      <div className={tab === "analysis" ? "space-y-6" : "hidden"}>
      {/* Input Section */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
            {t.keywordLabel}
          </label>
          <div className="flex gap-3">
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleGenerate()}
              placeholder={t.keywordPlaceholder}
              className="flex-1 px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              onClick={handleGenerate}
              disabled={!keyword.trim() || isLoading}
              className="px-6 py-3 rounded-xl bg-gradient-to-r from-indigo-500 to-blue-500 text-white font-medium shadow-lg shadow-indigo-500/25 hover:shadow-indigo-500/40 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center gap-2"
            >
              {isLoading ? (
                <>
                  <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  {t.generating}
                </>
              ) : (
                <>
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                  </svg>
                  {t.generate}
                </>
              )}
            </button>
          </div>
        </div>

        {error && (
          <div className="p-4 bg-red-50 dark:bg-red-900/20 rounded-xl border border-red-200 dark:border-red-800">
            <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
          </div>
        )}
      </div>

      {/* Results Section */}
      {faqs.length > 0 && (
        <div className="space-y-4">
          {/* Results Header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                {t.generatedCount(faqs.length)}
              </h2>
              {source === "ai" && (
                <span className="px-2 py-1 text-xs font-medium bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300 rounded-full">
                  {t.aiGenerated}
                </span>
              )}
              {source === "pattern" && (
                <span className="px-2 py-1 text-xs font-medium bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300 rounded-full">
                  {t.templateBased}
                </span>
              )}
            </div>
            <button
              onClick={copyAllQuestions}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors"
            >
              {copiedAll ? (
                <>
                  <svg className="w-4 h-4 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  {t.copied}
                </>
              ) : (
                <>
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                  </svg>
                  {t.copyAll}
                </>
              )}
            </button>
          </div>

          {/* FAQ List */}
          <div className="space-y-3">
            {faqs.map((faq, index) => (
              <div 
                key={index}
                className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-4 hover:border-indigo-300 dark:hover:border-indigo-600 transition-colors group"
              >
                <div className="flex items-start gap-4">
                  <div className="flex-shrink-0 w-8 h-8 rounded-full bg-indigo-100 dark:bg-indigo-900/50 flex items-center justify-center text-indigo-600 dark:text-indigo-400 font-semibold text-sm">
                    {index + 1}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-slate-900 dark:text-white font-medium">
                      {faq.question}
                    </p>
                    <div className="flex items-center gap-2 mt-2">
                      <span className={`px-2 py-0.5 rounded text-xs font-medium ${getIntentColor(faq.searchIntent)}`}>
                        {getIntentLabel(faq.searchIntent)}
                      </span>
                      <span className="px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-400">
                        {t.questionType(faq.questionType.charAt(0).toUpperCase() + faq.questionType.slice(1))}
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => copyQuestion(index)}
                    className="flex-shrink-0 p-2 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 opacity-0 group-hover:opacity-100 transition-all"
                    title={t.copyQuestion}
                  >
                    {copiedIndex === index ? (
                      <svg className="w-5 h-5 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                    ) : (
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                      </svg>
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* URL Check Section */}
          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-teal-100 dark:bg-teal-900/50">
                <svg className="w-5 h-5 text-teal-600 dark:text-teal-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
                </svg>
              </div>
              <div>
                <h3 className="font-semibold text-slate-900 dark:text-white">{t.check.title}</h3>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {t.check.description}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <div
                role="radiogroup"
                aria-label={t.check.sourceLabel}
                className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-700"
              >
                {(["live", "mapping", "site"] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={checkMode === value}
                    onClick={() => setCheckMode(value)}
                    className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                      checkMode === value
                        ? "bg-white dark:bg-slate-800 text-teal-700 dark:text-teal-300 shadow-sm"
                        : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    {value === "live" ? t.check.sourceLive : value === "mapping" ? t.check.sourceMapping : t.check.sourceSite}
                  </button>
                ))}
              </div>
              {checkMode !== "live" && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {checkMode === "mapping" ? t.check.sourceMappingHint : t.check.sourceSiteHint}{" "}
                  <Link href="/helper/content-mapping" className="text-teal-600 dark:text-teal-400 hover:underline">
                    {t.check.openMapping}
                  </Link>
                </p>
              )}
            </div>

            {checkMode === "site" && (
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                {t.check.titleFilterLabel}
              </label>
            )}
            <div className="flex gap-3">
              <input
                type={checkMode === "live" ? "url" : "text"}
                value={checkInput}
                onChange={(e) => (checkMode === "site" ? setTitleFilter(e.target.value) : setCheckUrl(e.target.value))}
                onKeyDown={(e) => e.key === "Enter" && handleCheck()}
                placeholder={
                  checkMode === "site"
                    ? t.check.titleFilterPlaceholder
                    : checkMode === "mapping"
                    ? t.check.mappingPlaceholder
                    : t.check.urlPlaceholder
                }
                className="flex-1 px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
              <button
                onClick={handleCheck}
                disabled={!checkInput.trim() || isChecking}
                className="px-6 py-3 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 text-white font-medium shadow-lg shadow-teal-500/25 hover:shadow-teal-500/40 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center gap-2"
              >
                {isChecking ? (
                  <>
                    <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    {t.check.checking}
                  </>
                ) : (
                  <>
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
                    </svg>
                    {t.check.check}
                  </>
                )}
              </button>
            </div>

            {checkError && (
              <div className="p-4 bg-red-50 dark:bg-red-900/20 rounded-xl border border-red-200 dark:border-red-800">
                <p className="text-sm text-red-600 dark:text-red-400">{checkError}</p>
              </div>
            )}
          </div>

          {/* Check Results */}
          {checkSummary && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Summary */}
              <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6">
                <div className="mb-4">
                  <h3 className="font-semibold text-slate-900 dark:text-white">{t.result.title}</h3>
                  {contentSource && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 break-all">
                      {contentSource.type === "mapping"
                        ? t.result.sourceMapping(
                            contentSource.crawledAt ? new Date(contentSource.crawledAt).toLocaleString(intlLocale) : null
                          )
                        : t.result.sourceLive}
                      {" · "}
                      {contentSource.title ? `${contentSource.title} – ` : ""}
                      {contentSource.url}
                    </p>
                  )}
                  {coverageScope && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {t.result.sourceSite(coverageScope.titleFilter, coverageScope.pagesScanned, coverageScope.pagesMatched)}
                    </p>
                  )}
                </div>
                
                {/* Coverage Bar */}
                <div className="mb-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm text-slate-600 dark:text-slate-400">{t.result.coverage}</span>
                    <span className={`font-semibold ${
                      checkSummary.coverage >= 70 ? "text-green-600" :
                      checkSummary.coverage >= 40 ? "text-amber-600" : "text-red-600"
                    }`}>
                      {checkSummary.coverage}%
                    </span>
                  </div>
                  <div className="h-3 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                    <div 
                      className={`h-full transition-all ${
                        checkSummary.coverage >= 70 ? "bg-green-500" :
                        checkSummary.coverage >= 40 ? "bg-amber-500" : "bg-red-500"
                      }`}
                      style={{ width: `${checkSummary.coverage}%` }}
                    />
                  </div>
                </div>

                {/* Stats */}
                <div className="grid grid-cols-3 gap-4">
                  <div className="text-center p-3 bg-green-50 dark:bg-green-900/20 rounded-xl">
                    <div className="text-2xl font-bold text-green-600 dark:text-green-400">{checkSummary.found}</div>
                    <div className="text-xs text-green-700 dark:text-green-300">{t.status.found}</div>
                  </div>
                  <div className="text-center p-3 bg-amber-50 dark:bg-amber-900/20 rounded-xl">
                    <div className="text-2xl font-bold text-amber-600 dark:text-amber-400">{checkSummary.partial}</div>
                    <div className="text-xs text-amber-700 dark:text-amber-300">{t.status.partial}</div>
                  </div>
                  <div className="text-center p-3 bg-red-50 dark:bg-red-900/20 rounded-xl">
                    <div className="text-2xl font-bold text-red-600 dark:text-red-400">{checkSummary.missing}</div>
                    <div className="text-xs text-red-700 dark:text-red-300">{t.status.missing}</div>
                  </div>
                </div>
              </div>

              <FaqCoverageCharts
                results={checkResults}
                intentByQuestion={intentByQuestion}
                urls={coverageScope ? chartUrls : undefined}
              />
              </div>

              {/* URL Overview (Content-Mapping) */}
              {coverageScope && urlOverview.length > 0 && (
                <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                  <div className="px-6 pt-5 pb-3">
                    <h3 className="font-semibold text-slate-900 dark:text-white">{t.overview.title}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{t.overview.description}</p>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-y border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-700/40 text-left text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">
                          <th className="px-6 py-2 font-medium">{t.overview.url}</th>
                          <th className="px-3 py-2 font-medium text-right w-28">{t.status.found}</th>
                          <th className="px-3 py-2 font-medium text-right w-28">{t.status.partial}</th>
                          <th className="px-6 py-2 font-medium text-right w-24">{t.overview.total}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                        {urlOverview.map((row) => (
                          <tr key={row.inventoryId} className="align-top">
                            <td className="px-6 py-3">
                              <a
                                href={row.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-medium text-teal-700 dark:text-teal-300 hover:underline"
                              >
                                {row.title || row.url}
                              </a>
                              {row.title && (
                                <div className="text-xs text-slate-500 dark:text-slate-400 break-all">{row.url}</div>
                              )}
                              <details className="mt-1">
                                <summary className="cursor-pointer text-xs text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 select-none">
                                  {t.overview.showQuestions}
                                </summary>
                                <ul className="mt-2 space-y-1">
                                  {row.answered.map((q) => (
                                    <li key={`a-${q}`} className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300">
                                      <span className={`flex-shrink-0 px-1.5 py-0.5 rounded font-medium ${getStatusColor("found")}`}>
                                        {t.status.found}
                                      </span>
                                      {q}
                                    </li>
                                  ))}
                                  {row.partial.map((q) => (
                                    <li key={`p-${q}`} className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300">
                                      <span className={`flex-shrink-0 px-1.5 py-0.5 rounded font-medium ${getStatusColor("partial")}`}>
                                        {t.status.partial}
                                      </span>
                                      {q}
                                    </li>
                                  ))}
                                </ul>
                              </details>
                            </td>
                            <td className="px-3 py-3 text-right tabular-nums font-semibold text-green-600 dark:text-green-400">
                              {row.answered.length || "–"}
                            </td>
                            <td className="px-3 py-3 text-right tabular-nums font-semibold text-amber-600 dark:text-amber-400">
                              {row.partial.length || "–"}
                            </td>
                            <td className="px-6 py-3 text-right tabular-nums font-semibold text-slate-900 dark:text-white">
                              {row.answered.length + row.partial.length}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="border-t-2 border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/40 font-semibold">
                          <td className="px-6 py-3 text-slate-900 dark:text-white">{t.overview.totals(urlOverview.length)}</td>
                          <td className="px-3 py-3 text-right tabular-nums text-green-600 dark:text-green-400">
                            {urlOverview.reduce((sum, r) => sum + r.answered.length, 0)}
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums text-amber-600 dark:text-amber-400">
                            {urlOverview.reduce((sum, r) => sum + r.partial.length, 0)}
                          </td>
                          <td className="px-6 py-3 text-right tabular-nums text-slate-900 dark:text-white">
                            {urlOverview.reduce((sum, r) => sum + r.answered.length + r.partial.length, 0)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              )}

              {/* Detailed Results */}
              {coverageScope && (
                <h3 className="font-semibold text-slate-900 dark:text-white pt-2">{t.overview.perQuestion}</h3>
              )}
              <div className="space-y-3">
                {checkResults.map((result, index) => (
                  <div 
                    key={index}
                    className={`bg-white dark:bg-slate-800 rounded-xl border p-4 ${
                      result.status === "found" 
                        ? "border-green-200 dark:border-green-800" 
                        : result.status === "partial"
                        ? "border-amber-200 dark:border-amber-800"
                        : "border-red-200 dark:border-red-800"
                    }`}
                  >
                    <div className="flex items-start gap-4">
                      <div className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center ${
                        result.status === "found" 
                          ? "bg-green-100 dark:bg-green-900/50" 
                          : result.status === "partial"
                          ? "bg-amber-100 dark:bg-amber-900/50"
                          : "bg-red-100 dark:bg-red-900/50"
                      }`}>
                        {result.status === "found" ? (
                          <svg className="w-5 h-5 text-green-600 dark:text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                          </svg>
                        ) : result.status === "partial" ? (
                          <svg className="w-5 h-5 text-amber-600 dark:text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                        ) : (
                          <svg className="w-5 h-5 text-red-600 dark:text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                          </svg>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-slate-900 dark:text-white font-medium">
                          {result.question}
                        </p>
                        <div className="flex items-center gap-2 mt-2">
                          <span className={`px-2 py-0.5 rounded text-xs font-medium ${getStatusColor(result.status)}`}>
                            {getStatusLabel(result.status)}
                          </span>
                          {result.matchType !== "none" && (
                            <span className="px-2 py-0.5 rounded text-xs font-medium bg-slate-200 text-slate-700 dark:bg-slate-600 dark:text-slate-300">
                              {getMatchTypeLabel(result.matchType)}
                            </span>
                          )}
                          {!result.matches && (
                            <span className="text-xs text-slate-500">
                              {t.result.confidence(result.confidence)}
                            </span>
                          )}
                        </div>
                        {result.evidence && (
                          <div className="mt-2 p-2 bg-slate-50 dark:bg-slate-700/50 rounded-lg">
                            <p className="text-xs text-slate-600 dark:text-slate-400 italic">
                              &quot;{result.evidence}&quot;
                            </p>
                          </div>
                        )}
                        {result.matches && result.matches.length > 0 && (
                          <div className="mt-3">
                            <p className="text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                              {t.result.foundOn(result.matches.length)}
                            </p>
                            <ul className="space-y-1">
                              {result.matches.map((m) => (
                                <li key={m.inventoryId} className="flex items-start gap-2 text-xs">
                                  <span
                                    className={`flex-shrink-0 px-1.5 py-0.5 rounded font-medium ${
                                      m.status === "answered" ? getStatusColor("found") : getStatusColor("partial")
                                    }`}
                                  >
                                    {m.status === "answered" ? t.status.found : t.status.partial}
                                  </span>
                                  <div className="min-w-0">
                                    <a
                                      href={m.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-teal-700 dark:text-teal-300 hover:underline break-all"
                                    >
                                      {m.title || m.url}
                                    </a>
                                    <span className="text-slate-500 dark:text-slate-400">
                                      {" · "}
                                      {m.heading ?? t.result.intro}
                                      {" · "}
                                      {t.result.similarity(Math.round(m.similarity * 100))}
                                    </span>
                                  </div>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Recommendation */}
              <div className={`rounded-xl p-4 border ${
                checkSummary.coverage >= 70 
                  ? "bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800"
                  : checkSummary.coverage >= 40
                  ? "bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800"
                  : "bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800"
              }`}>
                <div className="flex items-start justify-between gap-4 mb-3">
                  <h3 className={`font-medium ${
                    checkSummary.coverage >= 70 
                      ? "text-green-900 dark:text-green-100"
                      : checkSummary.coverage >= 40
                      ? "text-amber-900 dark:text-amber-100"
                      : "text-red-900 dark:text-red-100"
                  }`}>
                    {checkSummary.coverage >= 70 
                      ? t.result.goodCoverage 
                      : checkSummary.coverage >= 40 
                      ? t.result.improvementPotential 
                      : t.result.gapsFound}
                  </h3>
                  
                  {/* Copy Button - nur anzeigen wenn es fehlende/teilweise Fragen gibt */}
                  {checkResults.some(r => r.status === "missing" || r.status === "partial") && (
                    <div className="flex items-center gap-2">
                      {taskCopySuccess && (
                        <span className="text-sm text-green-700 dark:text-green-400 flex items-center gap-1">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                          </svg>
                          {t.result.todosCopied}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          const missingQuestions = checkResults.filter(r => r.status === "missing");
                          const partialQuestions = checkResults.filter(r => r.status === "partial");
                          
                          const scopeLine = coverageScope
                            ? t.result.sourceSite(coverageScope.titleFilter, coverageScope.pagesScanned, coverageScope.pagesMatched)
                            : `URL: ${contentSource?.url ?? checkUrl}`;
                          const taskText = `${t.task.title(faqKeyword || keyword)}
${scopeLine}

${missingQuestions.length > 0 ? `${t.task.missingAnswers(missingQuestions.length)}
${missingQuestions.map((q, i) => `${i + 1}. ${q.question}`).join("\n")}` : ""}

${partialQuestions.length > 0 ? `${t.task.incompleteAnswers(partialQuestions.length)}
${partialQuestions.map((q, i) => `${i + 1}. ${q.question}${q.matches?.[0] ? `
   URL: ${q.matches[0].url}` : ""}
   → ${q.evidence || t.task.extendAnswer}`).join("\n")}` : ""}

${t.task.recommendation} ${checkSummary.coverage >= 40 
                            ? t.task.recommendationImprove
                            : t.task.recommendationExtend}`;
                          
                          await navigator.clipboard.writeText(taskText.trim());
                          setTaskCopySuccess(true);
                          setTimeout(() => setTaskCopySuccess(false), 2000);
                        }}
                        className={`flex items-center gap-1.5 px-3 py-1.5 text-sm font-semibold text-white rounded-lg transition-colors shadow-sm ${
                          checkSummary.coverage >= 40
                            ? "bg-amber-600 hover:bg-amber-700 dark:bg-amber-500 dark:hover:bg-amber-600"
                            : "bg-red-600 hover:bg-red-700 dark:bg-red-500 dark:hover:bg-red-600"
                        }`}
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3" />
                        </svg>
                        {t.result.copyAsTask}
                      </button>
                      <button
                        type="button"
                        onClick={handleSave}
                        disabled={isSaving}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-semibold text-white rounded-lg transition-colors shadow-sm bg-fuchsia-600 hover:bg-fuchsia-700 dark:bg-fuchsia-500 dark:hover:bg-fuchsia-600 disabled:opacity-60 disabled:cursor-wait"
                      >
                        {isSaving ? (
                          <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                          </svg>
                        ) : (
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
                          </svg>
                        )}
                        {isSaving ? t.save.saving : t.save.button}
                      </button>
                    </div>
                  )}
                </div>
                {(isSaving || saveError) && (
                  <p className={`text-sm mb-3 ${saveError ? "text-red-600 dark:text-red-400" : "text-slate-600 dark:text-slate-300"}`}>
                    {saveError || t.save.savingHint}
                  </p>
                )}
                
                <p className={`text-sm mb-4 ${
                  checkSummary.coverage >= 70 
                    ? "text-green-800 dark:text-green-200"
                    : checkSummary.coverage >= 40
                    ? "text-amber-800 dark:text-amber-200"
                    : "text-red-800 dark:text-red-200"
                }`}>
                  {checkSummary.coverage >= 70 
                    ? t.result.goodCoverageText
                    : checkSummary.coverage >= 40 
                    ? t.result.improvementText
                    : t.result.gapsText}
                </p>

                {/* Konkrete Liste der fehlenden/teilweisen Fragen */}
                {checkResults.some(r => r.status === "missing" || r.status === "partial") && (
                  <div className="space-y-3 pt-3 border-t border-current/10">
                    {checkResults.filter(r => r.status === "missing").length > 0 && (
                      <div>
                        <h4 className={`text-sm font-medium mb-2 ${
                          checkSummary.coverage >= 40
                            ? "text-amber-800 dark:text-amber-200"
                            : "text-red-800 dark:text-red-200"
                        }`}>
                          {t.result.missingAnswers}
                        </h4>
                        <ul className="space-y-1">
                          {checkResults.filter(r => r.status === "missing").map((result, index) => (
                            <li key={index} className={`text-sm flex items-start gap-2 ${
                              checkSummary.coverage >= 40
                                ? "text-amber-700 dark:text-amber-300"
                                : "text-red-700 dark:text-red-300"
                            }`}>
                              <svg className="w-4 h-4 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                              </svg>
                              {result.question}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    
                    {checkResults.filter(r => r.status === "partial").length > 0 && (
                      <div>
                        <h4 className={`text-sm font-medium mb-2 ${
                          checkSummary.coverage >= 40
                            ? "text-amber-800 dark:text-amber-200"
                            : "text-red-800 dark:text-red-200"
                        }`}>
                          {t.result.incompleteAnswers}
                        </h4>
                        <ul className="space-y-1">
                          {checkResults.filter(r => r.status === "partial").map((result, index) => (
                            <li key={index} className={`text-sm ${
                              checkSummary.coverage >= 40
                                ? "text-amber-700 dark:text-amber-300"
                                : "text-red-700 dark:text-red-300"
                            }`}>
                              <div className="flex items-start gap-2">
                                <svg className="w-4 h-4 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                                </svg>
                                {result.question}
                              </div>
                              {result.evidence && (
                                <p className="text-xs ml-6 mt-0.5 opacity-80">{t.result.existing(result.evidence)}</p>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Intent Legend */}
          {!checkSummary && (
            <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-4 border border-slate-200 dark:border-slate-700">
              <h3 className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-3">{t.intentLegend.title}</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="flex items-start gap-2">
                  <span className="px-2 py-0.5 rounded text-xs font-medium bg-blue-600 text-white dark:bg-blue-500">
                    {t.intents.informational}
                  </span>
                  <span className="text-xs text-slate-600 dark:text-slate-400">
                    {t.intentLegend.informational}
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="px-2 py-0.5 rounded text-xs font-medium bg-green-600 text-white dark:bg-green-500">
                    {t.intents.transactional}
                  </span>
                  <span className="text-xs text-slate-600 dark:text-slate-400">
                    {t.intentLegend.transactional}
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="px-2 py-0.5 rounded text-xs font-medium bg-purple-600 text-white dark:bg-purple-500">
                    {t.intents.navigational}
                  </span>
                  <span className="text-xs text-slate-600 dark:text-slate-400">
                    {t.intentLegend.navigational}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Tips */}
          {!checkSummary && (
            <div className="bg-indigo-50 dark:bg-indigo-900/20 rounded-xl p-4 border border-indigo-200 dark:border-indigo-800">
              <h3 className="font-medium text-indigo-900 dark:text-indigo-100 mb-2">{t.tips.title}</h3>
              <ul className="text-sm text-indigo-800 dark:text-indigo-200 space-y-1">
                {t.tips.items.map((tip) => (
                  <li key={tip}>• {tip}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Empty State */}
      {!isLoading && faqs.length === 0 && !error && (
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-12 text-center">
          <div className="inline-flex p-4 rounded-full bg-indigo-100 dark:bg-indigo-900/50 mb-4">
            <svg className="w-8 h-8 text-indigo-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-2">
            {t.empty.title}
          </h3>
          <p className="text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {t.empty.text}
          </p>
        </div>
      )}
      </div>
    </div>
  );
}
