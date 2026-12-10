import { prisma } from "@/lib/prisma";
import { embedTexts, toVectorLiteral } from "@/lib/content-mapping/embeddings";

const SECTION_CANDIDATES = 60;
const MAX_SECTIONS = 8;
const SECTIONS_PER_URL = 2;
const MIN_SECTION_SIMILARITY = 0.3;
const SECTION_CHARS = 1500;

const VA_CANDIDATES = 40;
const MAX_VA_ANSWERS = 5;
const MIN_VA_SIMILARITY = 0.4;
const VA_ANSWER_CHARS = 2500;

const MAX_QUERY_TERMS = 15;
const STOPWORDS = new Set([
  "aber", "alle", "auch", "auf", "aus", "bei", "beim", "bin", "bis", "das", "dass", "dem", "den", "der", "des", "die",
  "ein", "eine", "einem", "einen", "einer", "eines", "für", "gibt", "hat", "haben", "ich", "ist", "kann", "können",
  "man", "mehr", "mit", "nach", "nicht", "noch", "oder", "sich", "sie", "sind", "über", "und", "uns", "unser",
  "unsere", "vom", "von", "was", "welche", "welcher", "welches", "wenn", "werden", "wie", "wir", "wird", "zum", "zur",
  "and", "are", "can", "does", "for", "how", "the", "what", "which", "with", "you", "your",
  "ubs",
]);

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface AssistantSource {
  index: number;
  type: "content" | "va";
  url: string | null;
  title: string;
  heading: string | null;
  approved?: boolean;
}

interface SectionHit {
  url: string;
  title: string | null;
  heading: string | null;
  headingPath: string[];
  text: string;
  similarity: number;
}

interface VaCandidate {
  id: string;
  question: string;
  answer: string;
  url: string | null;
  keyword: string;
  approvedAt: Date | null;
}

/** Bei kurzen Folgefragen ("und die Kosten?") fehlt der Bezug, daher kommt die vorherige Frage dazu. */
export function buildRetrievalQuery(messages: ChatMessage[]): string {
  const userTurns = messages.filter((m) => m.role === "user").map((m) => m.content.trim());
  const last = userTurns.at(-1) ?? "";
  const prev = userTurns.at(-2);
  return prev && last.split(/\s+/).length < 8 ? `${prev}\n${last}` : last;
}

function toPrefixTsQuery(text: string): string | null {
  const terms = [
    ...new Set(
      (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((t) => t.length >= 3 && !STOPWORDS.has(t))
    ),
  ].slice(0, MAX_QUERY_TERMS);
  return terms.length > 0 ? terms.map((t) => `${t}:*`).join(" | ") : null;
}

async function searchVaCandidates(query: string): Promise<VaCandidate[]> {
  const tsQuery = toPrefixTsQuery(query);
  if (!tsQuery) return [];
  return prisma.$queryRaw<VaCandidate[]>`
    WITH q AS (SELECT to_tsquery('simple', ${tsQuery}) AS "q"),
    docs AS (
      SELECT i."id", i."question", i."answer", i."url", i."approvedAt", s."keyword",
             to_tsvector('simple', s."keyword" || ' ' || i."question" || ' ' || i."answer") AS "doc"
      FROM "VaGapItem" i
      JOIN "VaGapSet" s ON s."id" = i."setId"
      WHERE i."answer" IS NOT NULL AND i."answer" <> ''
    )
    SELECT d."id", d."question", d."answer", d."url", d."approvedAt", d."keyword"
    FROM docs d, q
    WHERE d."doc" @@ q."q"
    ORDER BY ts_rank(d."doc", q."q") DESC
    LIMIT ${VA_CANDIDATES}::int
  `;
}

/** Nutzt den HNSW-Index in der inneren Abfrage; Status- und noindex-Filter greifen danach. */
async function searchSections(vector: number[]): Promise<SectionHit[]> {
  const literal = toVectorLiteral(vector);
  const rows = await prisma.$queryRaw<SectionHit[]>`
    WITH nearest AS (
      SELECT s."id", s."contentId", s."heading", s."headingPath", s."text",
             (1 - (s."embedding" <=> ${literal}::vector))::float AS "similarity"
      FROM "UrlContentSection" s
      WHERE s."embedding" IS NOT NULL
      ORDER BY s."embedding" <=> ${literal}::vector
      LIMIT ${SECTION_CANDIDATES}::int
    )
    SELECT i."url", c."title", n."heading", n."headingPath", left(n."text", ${SECTION_CHARS}::int) AS "text", n."similarity"
    FROM nearest n
    JOIN "UrlContent" c ON c."id" = n."contentId"
    JOIN "UrlInventory" i ON i."id" = c."inventoryId"
    WHERE c."status" = 'succeeded'
      AND (c."robots" IS NULL OR c."robots" NOT ILIKE '%noindex%')
      AND n."similarity" >= ${MIN_SECTION_SIMILARITY}::float
    ORDER BY n."similarity" DESC
  `;
  const perUrl = new Map<string, number>();
  const out: SectionHit[] = [];
  for (const row of rows) {
    const n = perUrl.get(row.url) ?? 0;
    if (n >= SECTIONS_PER_URL) continue;
    perUrl.set(row.url, n + 1);
    out.push(row);
    if (out.length >= MAX_SECTIONS) break;
  }
  return out;
}

function cosine(a: number[], b: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

/**
 * Sucht passende Content-Mapping-Abschnitte und Antworten aus den Verbesserungsvorschlägen
 * und liefert sie als nummerierten Kontextblock samt Quellenliste.
 */
export async function retrieveContext(query: string): Promise<{ context: string; sources: AssistantSource[] }> {
  const vaCandidates = await searchVaCandidates(query);
  const [queryVector, ...vaVectors] = await embedTexts([
    query,
    ...vaCandidates.map((c) => `${c.keyword}\n${c.question}`),
  ]);

  const sections = await searchSections(queryVector);
  const vaAnswers = vaCandidates
    .map((c, i) => ({ ...c, similarity: cosine(queryVector, vaVectors[i]) }))
    .filter((c) => c.similarity >= MIN_VA_SIMILARITY)
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, MAX_VA_ANSWERS);

  const sources: AssistantSource[] = [];
  const blocks: string[] = [];

  for (const s of sections) {
    const index = sources.length + 1;
    const heading = [...new Set([...s.headingPath, s.heading].filter(Boolean))].join(" > ") || null;
    sources.push({ index, type: "content", url: s.url, title: s.title ?? s.url, heading });
    blocks.push(
      `[${index}] Website-Content\nURL: ${s.url}\nSeitentitel: ${s.title ?? "-"}\nAbschnitt: ${heading ?? "(Intro)"}\nText: ${s.text.replace(/\s+/g, " ").trim()}`
    );
  }

  for (const a of vaAnswers) {
    const index = sources.length + 1;
    const approved = a.approvedAt !== null;
    sources.push({ index, type: "va", url: a.url, title: a.question, heading: a.keyword, approved });
    blocks.push(
      `[${index}] Verbesserungsvorschlag (${approved ? "nach Fact-Check genehmigt" : "noch nicht genehmigt"})\nThema: ${a.keyword}\nFrage: ${a.question}${a.url ? `\nBezug-URL: ${a.url}` : ""}\nAntwort: ${a.answer.slice(0, VA_ANSWER_CHARS)}`
    );
  }

  return { context: blocks.join("\n\n---\n\n"), sources };
}

export function buildSystemPrompt(context: string): string {
  return `Du bist der virtuelle Assistent für den Website-Content der UBS Schweiz. Du beantwortest Fragen ausschließlich auf Basis der unten aufgeführten Quellen aus unserer internen Content-Datenbank.

Es gibt zwei Arten von Quellen:
- "Website-Content": Abschnitte, die so auf unserer Website veröffentlicht sind.
- "Verbesserungsvorschlag": von der Redaktion erarbeitete Antworten auf Fragen, die unsere Website bisher nicht oder nur teilweise beantwortet. Genehmigte Vorschläge sind fact-checked; nicht genehmigte sind Entwürfe.

Regeln:
- Antworte in der Sprache der Frage.
- Nutze nur Informationen aus den Quellen. Erfinde keine Zahlen, Gebühren, Zinssätze, Konditionen oder Produktnamen.
- Belege jede Aussage mit der Quellennummer in eckigen Klammern, z. B. [2] oder [1][4].
- Bevorzuge Website-Content und genehmigte Verbesserungsvorschläge. Stützt sich eine Aussage nur auf einen nicht genehmigten Vorschlag, weise kurz darauf hin.
- Wenn die Quellen die Frage nicht oder nur teilweise beantworten, sage das offen und nenne, was fehlt. Rate nicht.
- Antworte klar und kompakt: zuerst die direkte Antwort, dann Details. Aufzählungen mit "- " und **Fettdruck** sind erlaubt, keine Tabellen.

${context ? `Quellen:\n\n${context}` : "Für diese Frage wurden keine passenden Quellen gefunden."}`;
}
