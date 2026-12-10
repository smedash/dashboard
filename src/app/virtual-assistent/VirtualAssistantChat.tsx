"use client";

import React, { useEffect, useRef, useState } from "react";
import { useMessages } from "@/i18n/I18nProvider";
import { virtualAssistantMessages } from "@/i18n/messages/virtual-assistant";
import type { AssistantSource } from "@/lib/virtual-assistant";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: AssistantSource[];
  error?: boolean;
}

type StreamEvent =
  | { type: "sources"; sources: AssistantSource[] }
  | { type: "delta"; text: string }
  | { type: "done" }
  | { type: "error"; error: string };

/** Nur vollständige Frage-Antwort-Paare gehen als Verlauf an die API. */
function completedTurns(messages: Message[]): Message[] {
  const out: Message[] = [];
  for (let i = 0; i + 1 < messages.length; i++) {
    const [user, assistant] = [messages[i], messages[i + 1]];
    if (user.role === "user" && assistant.role === "assistant" && assistant.content && !assistant.error) {
      out.push(user, assistant);
      i++;
    }
  }
  return out;
}

function safeHref(url: string | null): string | null {
  return url && /^https?:\/\//i.test(url) ? url : null;
}

export function VirtualAssistantChat() {
  const t = useMessages(virtualAssistantMessages);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const updateAssistant = (id: string, patch: (m: Message) => Partial<Message>) =>
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch(m) } : m)));

  const ask = async (question: string) => {
    if (!question.trim() || isLoading) return;
    const userMessage: Message = { id: crypto.randomUUID(), role: "user", content: question.trim() };
    const assistantId = crypto.randomUUID();
    const history = [...completedTurns(messages), userMessage].map(({ role, content }) => ({ role, content }));

    setMessages((prev) => [...prev, userMessage, { id: assistantId, role: "assistant", content: "" }]);
    setInput("");
    setIsLoading(true);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch("/api/virtual-assistent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error || `HTTP ${res.status}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const event = JSON.parse(line) as StreamEvent;
          if (event.type === "sources") updateAssistant(assistantId, () => ({ sources: event.sources }));
          else if (event.type === "delta") updateAssistant(assistantId, (m) => ({ content: m.content + event.text }));
          else if (event.type === "error") throw new Error(event.error);
        }
      }
    } catch (error) {
      if (controller.signal.aborted) {
        setMessages((prev) => prev.filter((m) => m.id !== assistantId || m.content));
        return;
      }
      updateAssistant(assistantId, (m) => ({
        content: `${m.content}${m.content ? "\n\n" : ""}${t.errorPrefix(error instanceof Error ? error.message : t.unknownError)}`,
        error: true,
      }));
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setIsLoading(false);
      inputRef.current?.focus();
    }
  };

  const reset = () => {
    abortRef.current?.abort();
    setMessages([]);
    setInput("");
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      ask(input);
    }
  };

  return (
    <div className="flex h-dvh flex-col bg-slate-50 text-slate-900" style={{ colorScheme: "light" }}>
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-4">
          <div className="rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 p-2 shadow-lg shadow-violet-500/25">
            <svg className="h-6 w-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M8.625 12a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H8.25m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H12m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0h-.375M21 12c0 4.556-4.03 8.25-9 8.25a9.764 9.764 0 01-2.555-.337A5.972 5.972 0 015.41 20.97a5.969 5.969 0 01-.474-.065 4.48 4.48 0 00.978-2.025c.09-.457-.133-.901-.467-1.226C3.93 16.178 3 14.189 3 12c0-4.556 4.03-8.25 9-8.25s9 3.694 9 8.25z"
              />
            </svg>
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-semibold text-slate-900">{t.title}</h1>
            <p className="truncate text-sm text-slate-500">{t.subtitle}</p>
          </div>
          {messages.length > 0 && (
            <button
              onClick={reset}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 transition hover:bg-slate-100"
            >
              {t.newChat}
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl space-y-6 px-4 py-6">
          {messages.length === 0 ? (
            <div className="flex flex-col items-center pt-16 text-center">
              <h2 className="mb-2 text-xl font-semibold text-slate-900">{t.welcomeTitle}</h2>
              <p className="mb-8 max-w-lg text-slate-500">{t.welcomeText}</p>
              <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
                {t.suggestedPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    onClick={() => ask(prompt)}
                    className="rounded-xl border border-slate-200 bg-white p-4 text-left text-sm text-slate-700 shadow-sm transition hover:border-violet-300 hover:bg-violet-50"
                  >
                    <span className="mr-2 text-violet-500">→</span>
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) =>
              m.role === "user" ? (
                <div key={m.id} className="flex justify-end">
                  <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-gradient-to-br from-violet-500 to-purple-600 px-4 py-3 text-white">
                    {m.content}
                  </p>
                </div>
              ) : (
                <div key={m.id} className="flex justify-start">
                  <div
                    className={`w-full max-w-[85%] rounded-2xl rounded-bl-md border px-4 py-3 ${
                      m.error ? "border-red-200 bg-red-50" : "border-slate-200 bg-white shadow-sm"
                    }`}
                  >
                    {m.content ? (
                      <MessageContent content={m.content} sources={m.sources ?? []} />
                    ) : (
                      <div className="flex items-center gap-3 text-sm text-slate-500">
                        <span className="flex gap-1">
                          {[0, 150, 300].map((delay) => (
                            <span
                              key={delay}
                              className="h-2 w-2 animate-bounce rounded-full bg-violet-500"
                              style={{ animationDelay: `${delay}ms` }}
                            />
                          ))}
                        </span>
                        {t.searching}
                      </div>
                    )}
                    {m.sources && m.content && !(isLoading && m === messages.at(-1)) && (
                      <SourceList sources={m.sources} />
                    )}
                  </div>
                </div>
              )
            )
          )}
          <div ref={endRef} />
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask(input);
          }}
          className="mx-auto flex max-w-3xl gap-3 px-4 pt-4"
        >
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={t.inputPlaceholder}
            rows={1}
            autoFocus
            maxLength={4000}
            className="flex-1 resize-none rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 placeholder-slate-400 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-violet-500"
            style={{ minHeight: "48px", maxHeight: "160px" }}
          />
          {isLoading ? (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="rounded-xl border border-slate-300 bg-white px-5 py-3 font-medium text-slate-700 transition hover:bg-slate-100"
            >
              {t.stop}
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              aria-label={t.send}
              className="rounded-xl bg-gradient-to-r from-violet-500 to-purple-600 px-5 py-3 font-medium text-white shadow-lg shadow-violet-500/25 transition disabled:cursor-not-allowed disabled:opacity-50"
            >
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
              </svg>
            </button>
          )}
        </form>
        <p className="mx-auto max-w-3xl px-4 py-3 text-center text-xs text-slate-400">{t.footer}</p>
      </footer>
    </div>
  );
}

function SourceList({ sources }: { sources: AssistantSource[] }) {
  const t = useMessages(virtualAssistantMessages);
  return (
    <div className="mt-4 border-t border-slate-200 pt-3">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{t.sources}</p>
      {sources.length === 0 ? (
        <p className="text-xs text-slate-400">{t.noSources}</p>
      ) : (
        <ol className="space-y-1.5">
          {sources.map((s) => {
            const href = safeHref(s.url);
            const badge =
              s.type === "content" ? t.sourceContent : s.approved ? t.sourceVaApproved : t.sourceVaDraft;
            const badgeClass =
              s.type === "content"
                ? "bg-sky-100 text-sky-700"
                : s.approved
                  ? "bg-emerald-100 text-emerald-700"
                  : "bg-amber-100 text-amber-800";
            return (
              <li key={s.index} id={`source-${s.index}`} className="flex items-start gap-2 text-xs">
                <span className="mt-0.5 w-5 shrink-0 text-right font-mono text-slate-400">{s.index}</span>
                <span className={`shrink-0 rounded px-1.5 py-0.5 ${badgeClass}`}>{badge}</span>
                <span className="min-w-0 text-slate-700">
                  {href ? (
                    <a href={href} target="_blank" rel="noopener noreferrer" className="hover:text-violet-600 hover:underline">
                      {s.title}
                    </a>
                  ) : (
                    s.title
                  )}
                  {s.heading && <span className="text-slate-400"> · {s.heading}</span>}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

function renderInline(text: string, sources: AssistantSource[], keyPrefix: string): React.ReactNode[] {
  const byIndex = new Map(sources.map((s) => [s.index, s]));
  return text.split(/(\*\*[^*]+\*\*|\[\d+\])/g).map((part, i) => {
    const key = `${keyPrefix}-${i}`;
    const bold = part.match(/^\*\*([^*]+)\*\*$/);
    if (bold) return <strong key={key}>{bold[1]}</strong>;
    const cite = part.match(/^\[(\d+)\]$/);
    if (cite) {
      const source = byIndex.get(Number(cite[1]));
      if (!source) return <span key={key}>{part}</span>;
      const href = safeHref(source.url);
      return (
        <a
          key={key}
          href={href ?? `#source-${source.index}`}
          target={href ? "_blank" : undefined}
          rel={href ? "noopener noreferrer" : undefined}
          title={source.title}
          className="mx-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded bg-violet-100 px-1 align-super text-[10px] font-semibold text-violet-700 no-underline hover:bg-violet-200"
        >
          {source.index}
        </a>
      );
    }
    return <span key={key}>{part.replace(/\*\*/g, "")}</span>;
  });
}

function MessageContent({ content, sources }: { content: string; sources: AssistantSource[] }) {
  return (
    <div className="space-y-2 text-sm leading-relaxed text-slate-800">
      {content.split("\n").map((line, i) => {
        const key = String(i);
        const heading = line.match(/^#{1,4}\s+(.*)$/);
        if (heading) {
          return (
            <h3 key={key} className="mt-3 font-semibold text-slate-900">
              {renderInline(heading[1].replace(/\*\*/g, ""), sources, key)}
            </h3>
          );
        }
        if (line.startsWith(">")) {
          return (
            <p key={key} className="border-l-2 border-violet-300 pl-3 text-slate-600">
              {renderInline(line.replace(/^>\s?/, ""), sources, key)}
            </p>
          );
        }
        if (/^\s*[-•*]\s/.test(line)) {
          return (
            <li key={key} className="ml-5 list-disc">
              {renderInline(line.replace(/^\s*[-•*]\s/, ""), sources, key)}
            </li>
          );
        }
        if (/^\d+\.\s/.test(line)) {
          return (
            <li key={key} className="ml-5 list-decimal">
              {renderInline(line.replace(/^\d+\.\s/, ""), sources, key)}
            </li>
          );
        }
        if (!line.trim()) return <div key={key} className="h-1" />;
        return <p key={key}>{renderInline(line, sources, key)}</p>;
      })}
    </div>
  );
}
