import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { auth } from "@/lib/auth";
import { chatRateLimiter } from "@/lib/rate-limit";
import { buildRetrievalQuery, buildSystemPrompt, retrieveContext, type ChatMessage } from "@/lib/virtual-assistant";

export const maxDuration = 120;

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const MAX_MESSAGES = 20;
const MAX_MESSAGE_CHARS = 4000;

function parseMessages(body: unknown): ChatMessage[] | null {
  const raw = (body as { messages?: unknown } | null)?.messages;
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const messages = raw.slice(-MAX_MESSAGES);
  if (messages[0]?.role !== "user") messages.shift();
  const parsed: ChatMessage[] = [];
  for (const m of messages) {
    if (!m || (m.role !== "user" && m.role !== "assistant") || typeof m.content !== "string") return null;
    const content = m.content.trim();
    if (!content || content.length > MAX_MESSAGE_CHARS) return null;
    parsed.push({ role: m.role, content });
  }
  return parsed.length > 0 && parsed.at(-1)!.role === "user" ? parsed : null;
}

/** Antwortet als NDJSON-Stream: zuerst `sources`, dann `delta`-Textstücke, zum Schluss `done` oder `error`. */
export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { success, resetIn } = chatRateLimiter.check(session.user.id);
  if (!success) {
    return NextResponse.json(
      { error: `Rate limit erreicht. Bitte warte ${resetIn} Sekunden.` },
      { status: 429, headers: { "Retry-After": String(resetIn) } }
    );
  }

  const messages = parseMessages(await request.json().catch(() => null));
  if (!messages) {
    return NextResponse.json({ error: "Ungültige Nachrichten" }, { status: 400 });
  }

  let retrieved: Awaited<ReturnType<typeof retrieveContext>>;
  try {
    retrieved = await retrieveContext(buildRetrievalQuery(messages));
  } catch (e) {
    console.error("[virtual-assistent] Suche fehlgeschlagen", e);
    return NextResponse.json({ error: "Die Content-Suche ist fehlgeschlagen" }, { status: 500 });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: unknown) => {
        if (!request.signal.aborted) controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };
      send({ type: "sources", sources: retrieved.sources });
      try {
        const response = client.messages.stream({
          model: "claude-sonnet-4-6",
          max_tokens: 2048,
          system: buildSystemPrompt(retrieved.context),
          messages,
        });
        request.signal.addEventListener("abort", () => response.abort());
        for await (const event of response) {
          if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
            send({ type: "delta", text: event.delta.text });
          }
        }
        send({ type: "done" });
      } catch (e) {
        if (!request.signal.aborted) {
          console.error("[virtual-assistent] Antwort fehlgeschlagen", e);
          send({ type: "error", error: e instanceof Error ? e.message : "Antwort fehlgeschlagen" });
        }
      } finally {
        if (!request.signal.aborted) controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}
