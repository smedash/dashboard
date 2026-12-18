"use client";

import { useState } from "react";
import { useMessages } from "@/i18n/I18nProvider";
import { urlCleanupMessages } from "@/i18n/messages/url-cleanup";

type Summary = {
  sheetName: string;
  headerRow: number;
  columns: Array<{ header: string; field: string }>;
  ignoredColumns: string[];
  rowCount: number;
  matched: number;
  unmatched: number;
  unmatchedSample: string[];
  rowsChanged: number;
  fieldChanges: Record<string, number>;
  decisionCounts: { kill: number; keep: number; notAvailable: number };
  ownerConflicts: Array<{ url: string; current: string; next: string }>;
  issues: Array<{ row: number; url: string; message: string }>;
};

export function ReviewImport({ onClose, onImported }: { onClose: () => void; onImported: () => void }) {
  const t = useMessages(urlCleanupMessages);
  const ri = t.reviewImport;
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Summary | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const fmt = (n: number) => n.toLocaleString(t.displayLocale);

  async function send(isPreview: boolean) {
    if (!file) return;
    setBusy(true);
    setMsg(null);
    try {
      const fd = new FormData();
      fd.set("file", file);
      if (isPreview) fd.set("preview", "true");
      const res = await fetch("/api/url-cleanup/review-import", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || (isPreview ? ri.previewFailed : ri.importFailed));
      if (isPreview) {
        setPreview(data);
      } else {
        setPreview(null);
        setFile(null);
        setMsg(ri.done(fmt(data.updated), fmt(data.rescored)));
        onImported();
      }
    } catch (e) {
      setMsg(e instanceof Error ? e.message : t.error);
    } finally {
      setBusy(false);
    }
  }

  const changedFields = preview
    ? Object.entries(preview.fieldChanges).filter(([, n]) => n > 0)
    : [];

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 space-y-3">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold">{ri.title}</h3>
          <p className="text-xs text-slate-500 mt-1 max-w-3xl">{ri.description}</p>
        </div>
        <button type="button" onClick={onClose} className="text-xs text-slate-500 hover:underline">
          {ri.cancel}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="file"
          accept=".xlsx"
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null);
            setPreview(null);
            setMsg(null);
          }}
          className="text-sm"
        />
        <button
          type="button"
          disabled={!file || busy}
          onClick={() => send(true)}
          className="px-3 py-1.5 text-sm rounded-lg border border-slate-300 dark:border-slate-600 disabled:opacity-50"
        >
          {busy && !preview ? ri.pleaseWait : ri.preview}
        </button>
        <button
          type="button"
          disabled={!file || busy || !preview || preview.rowsChanged === 0}
          onClick={() => send(false)}
          className="px-3 py-1.5 text-sm rounded-lg bg-blue-600 text-white disabled:opacity-50"
        >
          {busy && preview ? ri.pleaseWait : ri.apply}
        </button>
      </div>

      {preview && (
        <div className="text-sm text-slate-600 dark:text-slate-300 space-y-2">
          <p className="text-xs text-slate-500">{ri.sheet(preview.sheetName, preview.headerRow)}</p>
          <p>{ri.matchSummary(fmt(preview.rowCount), fmt(preview.matched), fmt(preview.unmatched))}</p>
          <p className="text-xs">
            {ri.columnsFound} {preview.columns.map((c) => c.header).join(", ")}
          </p>
          {preview.ignoredColumns.length > 0 && (
            <p className="text-xs text-slate-400">
              {ri.columnsIgnored} {preview.ignoredColumns.join(", ")}
            </p>
          )}
          <p>
            {ri.decisions(
              preview.decisionCounts.kill,
              preview.decisionCounts.keep,
              preview.decisionCounts.notAvailable
            )}
          </p>
          {preview.rowsChanged > 0 ? (
            <div>
              <p className="font-medium">{ri.rowsChanged(fmt(preview.rowsChanged))}</p>
              <ul className="text-xs mt-1 flex flex-wrap gap-x-4 gap-y-1">
                {changedFields.map(([field, n]) => (
                  <li key={field}>
                    {ri.fields[field] ?? field}: {fmt(n)}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p>{ri.noChanges}</p>
          )}
          {preview.ownerConflicts.length > 0 && (
            <Details title={ri.ownerConflicts(preview.ownerConflicts.length)}>
              {preview.ownerConflicts.map((c) => (
                <li key={c.url} className="break-all">
                  {c.url.replace("https://www.ubs.com", "")}: <span className="line-through">{c.current}</span> → {c.next}
                </li>
              ))}
            </Details>
          )}
          {preview.issues.length > 0 && (
            <Details title={ri.issues(preview.issues.length)}>
              {preview.issues.map((issue) => (
                <li key={`${issue.row}-${issue.message}`} className="break-all">
                  {ri.row(issue.row)}: {issue.message}
                </li>
              ))}
            </Details>
          )}
          {preview.unmatchedSample.length > 0 && (
            <Details title={ri.unmatched}>
              {preview.unmatchedSample.map((url) => (
                <li key={url} className="break-all">
                  {url}
                </li>
              ))}
            </Details>
          )}
        </div>
      )}
      {msg && <p className="text-sm text-slate-600 dark:text-slate-300">{msg}</p>}
    </div>
  );
}

function Details({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="text-xs">
      <summary className="cursor-pointer text-amber-700 dark:text-amber-300">{title}</summary>
      <ul className="mt-1 ml-4 list-disc space-y-0.5 max-h-48 overflow-y-auto">{children}</ul>
    </details>
  );
}
