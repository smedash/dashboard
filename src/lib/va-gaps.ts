import Anthropic from "@anthropic-ai/sdk";
import type { VaGapItem, VaGapSet } from "@prisma/client";
import { normalizeContentLanguage } from "@/lib/content-workflow";
import { prisma } from "@/lib/prisma";

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const LANGUAGE_NAMES: Record<string, string> = { de: "Deutsch", en: "Englisch", fr: "Französisch", it: "Italienisch" };

export type VaGapStatus = "missing" | "partial";

export interface VaGapItemDto {
  id: string;
  question: string;
  searchIntent: string | null;
  status: VaGapStatus;
  evidence: string | null;
  url: string | null;
  answer: string | null;
  answerError: string | null;
  approvedAt: string | null;
  approvedByName: string | null;
}

export interface VaGapSetDto {
  id: string;
  keyword: string;
  scope: string;
  checkMode: string;
  coverage: number;
  language: string;
  createdAt: string;
  items: VaGapItemDto[];
}

/** Lädt die Anzeigenamen der Nutzer, die Antworten genehmigt haben. */
export async function loadApproverNames(items: Array<Pick<VaGapItem, "approvedById">>): Promise<Map<string, string>> {
  const ids = [...new Set(items.map((i) => i.approvedById).filter((id): id is string => !!id))];
  if (ids.length === 0) return new Map();
  const users = await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, email: true } });
  return new Map(users.map((u) => [u.id, u.name || u.email]));
}

export function toVaGapSetDto(set: VaGapSet & { items: VaGapItem[] }, approverNames = new Map<string, string>()): VaGapSetDto {
  return {
    id: set.id,
    keyword: set.keyword,
    scope: set.scope,
    checkMode: set.checkMode,
    coverage: set.coverage,
    language: set.language,
    createdAt: set.createdAt.toISOString(),
    items: set.items.map((i) => ({
      id: i.id,
      question: i.question,
      searchIntent: i.searchIntent,
      status: i.status as VaGapStatus,
      evidence: i.evidence,
      url: i.url,
      answer: i.answer,
      answerError: i.answerError,
      approvedAt: i.approvedAt?.toISOString() ?? null,
      approvedByName: i.approvedById ? approverNames.get(i.approvedById) ?? null : null,
    })),
  };
}

/** Schreibt eine ausführliche Antwort auf eine Frage, die der geprüfte Content nicht oder nur teilweise beantwortet. */
export async function generateVaGapAnswer(input: {
  keyword: string;
  question: string;
  status: VaGapStatus;
  evidence: string | null;
  url: string | null;
  language: string;
}): Promise<string> {
  const language = normalizeContentLanguage(input.language);
  const context =
    input.status === "partial"
      ? `Die Frage wird auf ${input.url ? `der Seite ${input.url}` : "unserer Website"} bisher nur teilweise beantwortet.${
          input.evidence ? ` Vorhandener Inhalt: "${input.evidence}"` : ""
        } Die neue Antwort soll diesen Inhalt vollständig ersetzen können und die fehlenden Aspekte ergänzen.`
      : "Die Frage wird auf unserer Website bisher gar nicht beantwortet.";

  const message = await client.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 2048,
    messages: [
      {
        role: "user",
        content: `Du bist SEO- und Content-Experte im Team der UBS Schweiz und schreibst Antworten für die UBS-Website und den virtuellen Assistenten der UBS. Wenn eine Antwort länderspezifisch ist, gehe vom Schweizer Markt aus.

Thema/Keyword: ${input.keyword}
Frage: ${input.question}

${context}

Schreibe eine umfangreiche, fachlich korrekte Antwort auf diese Frage, die die UBS auf ihrer Website veröffentlichen kann und die Nutzer sowie virtuelle Assistenten (Chatbots, KI-Suchen) direkt zitieren können.

Perspektive:
- Schreibe durchgehend aus Sicht der UBS: in der Wir-Form ("bei uns", "unsere Kundinnen und Kunden") oder direkt mit "UBS"
- Wo es um Anbieter, Banken oder Kanäle geht, nenne die UBS statt allgemeiner Formulierungen. Beispiel: statt "Eine Kreditkarte lässt sich bequem über die Website der jeweiligen Bank oder des Kartenanbieters online beantragen." schreibe "Eine Kreditkarte lässt sich bequem über die UBS-Website online beantragen."
- Verweise auf UBS-Kanäle nur allgemein (UBS-Website, UBS Digital Banking, Beratung in der Filiale oder per Telefon); keine anderen Banken oder Anbieter empfehlen

Anforderungen:
- Sprache: ${LANGUAGE_NAMES[language] ?? language}
- Beginne mit einer direkten Antwort in 1–2 Sätzen, danach die Vertiefung
- 200–400 Wörter, gegliedert in kurze Absätze; Aufzählungen mit "- " sind erlaubt, sonst kein Markdown (keine Überschriften, kein Fettdruck)
- Konkret und hilfreich: Voraussetzungen, Ablauf, Kosten, Fristen, Beispiele oder Vor- und Nachteile, soweit relevant
- Keine erfundenen Zahlen, Gebühren, Zinssätze, Konditionen oder UBS-Produktnamen; wo Werte variieren oder nicht bekannt sind, auf die aktuellen Konditionen bei UBS verweisen
- Sachlich und vertrauenswürdig, ohne übertriebene Werbesprache und ohne Verweis auf "diesen Text" oder "diese Seite"

Antworte NUR mit dem Antworttext.`,
      },
    ],
  });

  const textBlock = message.content.find((c) => c.type === "text");
  const answer = textBlock && textBlock.type === "text" ? textBlock.text.trim() : "";
  if (!answer) throw new Error("Leere KI-Antwort");
  return answer;
}
