"use client";

import { useMemo, useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { PieChart } from "@/components/charts/PieChart";
import { useMessages } from "@/i18n/I18nProvider";
import { seoHelperFaqGeneratorMessages } from "@/i18n/messages/seo-helper-faq-generator";

type Status = "found" | "partial" | "missing";

const STATUS_COLORS: Record<Status, string> = {
  found: "#16a34a",
  partial: "#f59e0b",
  missing: "#ef4444",
};

const INTENTS = ["informational", "transactional", "navigational"] as const;
const TOP_URLS = 8;
const URL_LABEL_CHARS = 28;

interface FaqCoverageChartsProps {
  results: Array<{ question: string; status: Status }>;
  intentByQuestion: Map<string, string>;
  urls?: Array<{ inventoryId: string; url: string; title: string | null; answered: number; partial: number }>;
}

type View = "status" | "intent" | "urls";

const tooltipStyle = {
  backgroundColor: "#1e293b",
  border: "1px solid #334155",
  borderRadius: "8px",
  color: "#f1f5f9",
};

function shortLabel(title: string | null, url: string): string {
  const label = title || url.replace(/^https?:\/\/[^/]+/, "");
  return label.length > URL_LABEL_CHARS ? `${label.slice(0, URL_LABEL_CHARS - 1)}…` : label;
}

export function FaqCoverageCharts({ results, intentByQuestion, urls }: FaqCoverageChartsProps) {
  const t = useMessages(seoHelperFaqGeneratorMessages);
  const [view, setView] = useState<View>("status");

  const statusData = useMemo(
    () =>
      (["found", "partial", "missing"] as const)
        .map((status) => ({
          name: t.status[status],
          value: results.filter((r) => r.status === status).length,
          color: STATUS_COLORS[status],
        }))
        .filter((d) => d.value > 0),
    [results, t]
  );

  const intentData = useMemo(
    () =>
      INTENTS.map((intent) => {
        const ofIntent = results.filter((r) => intentByQuestion.get(r.question) === intent);
        return {
          name: t.intents[intent],
          found: ofIntent.filter((r) => r.status === "found").length,
          partial: ofIntent.filter((r) => r.status === "partial").length,
          missing: ofIntent.filter((r) => r.status === "missing").length,
        };
      }).filter((d) => d.found + d.partial + d.missing > 0),
    [results, intentByQuestion, t]
  );

  const urlData = useMemo(
    () =>
      (urls ?? []).slice(0, TOP_URLS).map((u) => ({
        name: shortLabel(u.title, u.url),
        url: u.url,
        found: u.answered,
        partial: u.partial,
      })),
    [urls]
  );

  const views: View[] = urlData.length > 0 ? ["status", "intent", "urls"] : ["status", "intent"];
  const activeView = views.includes(view) ? view : "status";

  return (
    <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 flex flex-col">
      <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
        <h3 className="font-semibold text-slate-900 dark:text-white">{t.charts.title}</h3>
        <div className="inline-flex p-1 rounded-lg bg-slate-100 dark:bg-slate-700">
          {views.map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                activeView === v
                  ? "bg-white dark:bg-slate-800 text-teal-700 dark:text-teal-300 shadow-sm"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {t.charts.views[v]}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 text-slate-700 dark:text-slate-200">
        {activeView === "status" && <PieChart data={statusData} height={240} />}

        {activeView === "intent" && (
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={intentData} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
              <XAxis dataKey="name" stroke="#94a3b8" tick={{ fill: "#94a3b8", fontSize: 12 }} />
              <YAxis allowDecimals={false} stroke="#94a3b8" tick={{ fill: "#94a3b8", fontSize: 12 }} />
              <Tooltip contentStyle={tooltipStyle} itemStyle={{ color: "#f1f5f9" }} cursor={{ fill: "rgba(148,163,184,0.1)" }} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="found" name={t.status.found} stackId="s" fill={STATUS_COLORS.found} />
              <Bar dataKey="partial" name={t.status.partial} stackId="s" fill={STATUS_COLORS.partial} />
              <Bar dataKey="missing" name={t.status.missing} stackId="s" fill={STATUS_COLORS.missing} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}

        {activeView === "urls" && (
          <ResponsiveContainer width="100%" height={Math.max(240, urlData.length * 32 + 60)}>
            <BarChart data={urlData} layout="vertical" margin={{ top: 5, right: 10, left: 10, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" horizontal={false} />
              <XAxis type="number" allowDecimals={false} stroke="#94a3b8" tick={{ fill: "#94a3b8", fontSize: 12 }} />
              <YAxis
                type="category"
                dataKey="name"
                width={170}
                stroke="#94a3b8"
                tick={{ fill: "#94a3b8", fontSize: 11 }}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                itemStyle={{ color: "#f1f5f9" }}
                cursor={{ fill: "rgba(148,163,184,0.1)" }}
                labelFormatter={(_, payload) => (payload?.[0]?.payload as { url?: string } | undefined)?.url ?? ""}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="found" name={t.status.found} stackId="u" fill={STATUS_COLORS.found} />
              <Bar dataKey="partial" name={t.status.partial} stackId="u" fill={STATUS_COLORS.partial} radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
