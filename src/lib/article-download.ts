import { jsPDF } from "jspdf";
import { applyCanonicalArticleStyles } from "@/lib/article-html";
import { normalizeContentLanguage, slugify } from "@/lib/content-workflow";

export type ArticleDownloadSource = {
  title: string;
  slug?: string;
  htmlContent: string;
  language?: string | null;
  category?: string;
  createdAt?: string;
  metaTitle?: string | null;
  metaDescription?: string | null;
};

function fileBaseName(article: ArticleDownloadSource): string {
  return slugify(article.slug || article.title) || "artikel";
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&ndash;/g, "-")
    .replace(/&mdash;/g, "-")
    .replace(/&#\d+;/g, "");
}

function stripTags(html: string): string {
  return decodeEntities(
    html
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
  );
}

function pdfSafe(text: string): string {
  return text
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/Ä/g, "Ae")
    .replace(/Ö/g, "Oe")
    .replace(/Ü/g, "Ue")
    .replace(/ß/g, "ss")
    .replace(/→/g, "->")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2018\u2019]/g, "'");
}

function triggerDownload(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function buildArticleHtmlDocument(article: ArticleDownloadSource): string {
  let html = applyCanonicalArticleStyles(article.htmlContent || "", {
    createdAt: article.createdAt,
    language: article.language,
    category: article.category,
    metaTitle: article.metaTitle,
    metaDescription: article.metaDescription,
  });
  const lang = normalizeContentLanguage(article.language);
  const pageTitle = article.metaTitle?.trim() || article.title;
  const description = article.metaDescription?.trim();

  if (/<html[^>]*>/i.test(html)) {
    html = html.replace(/<html[^>]*>/i, `<html lang="${lang}">`);
  } else {
    html = `<!DOCTYPE html>\n<html lang="${lang}">\n<head>\n<meta charset="utf-8">\n</head>\n<body>\n${html}\n</body>\n</html>`;
  }

  if (!/<meta\s+charset=/i.test(html)) {
    html = html.replace(/<head[^>]*>/i, (open) => `${open}\n<meta charset="utf-8">`);
  }

  if (/<title>[\s\S]*?<\/title>/i.test(html)) {
    html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(pageTitle)}</title>`);
  } else {
    html = html.replace(/<head[^>]*>/i, (open) => `${open}\n<title>${escapeHtml(pageTitle)}</title>`);
  }

  if (description) {
    if (/<meta\s+name=["']description["']/i.test(html)) {
      html = html.replace(
        /<meta\s+name=["']description["'][^>]*>/i,
        `<meta name="description" content="${escapeHtml(description)}">`
      );
    } else {
      html = html.replace(
        /<title>[\s\S]*?<\/title>/i,
        (titleTag) => `${titleTag}\n<meta name="description" content="${escapeHtml(description)}">`
      );
    }
  }

  return html;
}

export function downloadArticleHtml(article: ArticleDownloadSource) {
  const html = buildArticleHtmlDocument(article);
  triggerDownload(`${fileBaseName(article)}.html`, new Blob([html], { type: "text/html;charset=utf-8" }));
}

type ArticleBlock = { tag: string; text: string };

function htmlToBlocks(html: string): ArticleBlock[] {
  const without = html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "");
  const blocks: ArticleBlock[] = [];
  const re = /<(h[1-3]|p|li|blockquote)[^>]*>([\s\S]*?)<\/\1>/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(without))) {
    const text = stripTags(match[2]);
    if (text) blocks.push({ tag: match[1].toLowerCase(), text });
  }
  return blocks;
}

export function downloadArticlePdf(article: ArticleDownloadSource) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 20;
  const contentWidth = pageWidth - 2 * margin;
  let y = 24;

  const checkPageBreak = (needed: number) => {
    if (y + needed > pageHeight - 18) {
      doc.addPage();
      y = 24;
    }
  };

  const blocks = htmlToBlocks(article.htmlContent || "");
  const title = article.title.trim() || "Artikel";

  doc.setDrawColor(230, 0, 0);
  doc.setFillColor(230, 0, 0);
  doc.rect(margin, y, 1.6, 14, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(28, 28, 28);
  const titleLines = doc.splitTextToSize(pdfSafe(title), contentWidth - 8);
  for (const line of titleLines) {
    checkPageBreak(10);
    doc.text(line, margin + 6, y + 6);
    y += 8;
  }
  y += 10;

  const writeParagraph = (text: string, opts?: { size?: number; bold?: boolean; indent?: number; gap?: number }) => {
    const size = opts?.size ?? 10;
    const indent = opts?.indent ?? 0;
    doc.setFont("helvetica", opts?.bold ? "bold" : "normal");
    doc.setFontSize(size);
    doc.setTextColor(28, 28, 28);
    const lines = doc.splitTextToSize(pdfSafe(text), contentWidth - indent);
    for (const line of lines) {
      checkPageBreak(size * 0.5 + 2);
      doc.text(line, margin + indent, y);
      y += size * 0.45 + 1.2;
    }
    y += opts?.gap ?? 3;
  };

  if (blocks.length === 0) {
    writeParagraph(stripTags(article.htmlContent || "Kein Inhalt."));
  } else {
    let skippedTitle = false;
    for (const block of blocks) {
      if (
        !skippedTitle &&
        block.tag === "h1" &&
        block.text.toLowerCase() === title.toLowerCase()
      ) {
        skippedTitle = true;
        continue;
      }
      skippedTitle = true;
      if (block.tag === "h1") {
        writeParagraph(block.text, { size: 16, bold: true, gap: 5 });
      } else if (block.tag === "h2") {
        y += 2;
        writeParagraph(block.text, { size: 13, bold: true, gap: 4 });
      } else if (block.tag === "h3") {
        writeParagraph(block.text, { size: 11, bold: true, gap: 3 });
      } else if (block.tag === "li") {
        writeParagraph(`- ${block.text}`, { size: 10, indent: 4, gap: 1.5 });
      } else if (block.tag === "blockquote") {
        doc.setTextColor(90, 90, 90);
        writeParagraph(block.text, { size: 10, indent: 6, gap: 3 });
      } else {
        writeParagraph(block.text, { size: 10, gap: 3.5 });
      }
    }
  }

  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(pdfSafe(title), margin, pageHeight - 10);
    doc.text(`${i} / ${totalPages}`, pageWidth - margin, pageHeight - 10, { align: "right" });
  }

  doc.save(`${fileBaseName(article)}.pdf`);
}

type InlineStyle = {
  bold?: boolean;
  italics?: boolean;
  underline?: { type: "single" };
  size?: number;
  color?: string;
};

const DOCX_COLOR = {
  text: "1C1C1C",
  muted: "5A5A5A",
  line: "E6E6E6",
  footer: "94A3B8",
} as const;

type BoxKind = "highlight" | "definition" | "example" | "tip" | "warning" | "cta" | "toc" | "faq";

const BOX_STYLES: Record<BoxKind, { fill: string; accent?: string; before: number; after: number }> = {
  highlight: { fill: "F6F6F6", accent: "1C1C1C", before: 120, after: 280 },
  definition: { fill: "F6F6F6", accent: "8E8D83", before: 120, after: 280 },
  example: { fill: "EEF2F6", accent: "4A6378", before: 120, after: 280 },
  tip: { fill: "F6F6F6", accent: "1C1C1C", before: 120, after: 280 },
  warning: { fill: "FFF5F5", accent: "E60000", before: 120, after: 280 },
  cta: { fill: "F6F6F6", before: 280, after: 280 },
  toc: { fill: "F6F6F6", before: 120, after: 280 },
  faq: { fill: "F8F8F8", accent: "8E8D83", before: 0, after: 160 },
};

function boxKindOf(el: Element): BoxKind | null {
  if (el.classList.contains("faq-item")) return "faq";
  if (el.classList.contains("toc")) return "toc";
  for (const kind of ["highlight", "definition", "example", "tip", "warning", "cta"] as const) {
    if (el.classList.contains(`${kind}-box`)) return kind;
  }
  return null;
}

export async function downloadArticleDocx(article: ArticleDownloadSource) {
  const {
    AlignmentType,
    BorderStyle,
    Document,
    ExternalHyperlink,
    Footer,
    HeadingLevel,
    LevelFormat,
    LineRuleType,
    Packer,
    PageNumber,
    Paragraph,
    ShadingType,
    TabStopType,
    Table,
    TableCell,
    TableRow,
    TextRun,
    WidthType,
  } = await import("docx");

  type Inline = InstanceType<typeof TextRun> | InstanceType<typeof ExternalHyperlink>;
  type Block = InstanceType<typeof Paragraph> | InstanceType<typeof Table>;

  const noBorder = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
  const noBorders = {
    top: noBorder,
    bottom: noBorder,
    left: noBorder,
    right: noBorder,
    insideHorizontal: noBorder,
    insideVertical: noBorder,
  };
  const spacer = (twips: number) =>
    new Paragraph({
      spacing: { before: 0, after: 0, line: Math.max(twips, 20), lineRule: LineRuleType.EXACT },
      children: [],
    });

  const title = article.title.trim() || "Artikel";
  const parsed = new DOMParser().parseFromString(article.htmlContent || "", "text/html");
  parsed.querySelectorAll("style, script, noscript").forEach((el) => el.remove());

  const collectInline = (node: Node, style: InlineStyle = {}): Inline[] => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = (node.textContent || "").replace(/\s+/g, " ");
      return text ? [new TextRun({ text, ...style })] : [];
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return [];
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    if (tag === "br") return [new TextRun({ text: "", break: 1 })];

    const next: InlineStyle = { ...style };
    if (tag === "strong" || tag === "b") next.bold = true;
    if (tag === "em" || tag === "i") next.italics = true;
    if (tag === "u") next.underline = { type: "single" };

    if (tag === "a") {
      const href = el.getAttribute("href") || "";
      const text = (el.textContent || "").replace(/\s+/g, " ");
      if (/^(https?:|mailto:)/i.test(href) && text.trim()) {
        return [
          new ExternalHyperlink({
            link: href,
            children: [new TextRun({ text, ...next, style: "Hyperlink" })],
          }),
        ];
      }
    }

    return Array.from(el.childNodes).flatMap((child) => collectInline(child, next));
  };

  const trimEdges = (root: Node) => {
    const walker = parsed.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const texts: Text[] = [];
    while (walker.nextNode()) texts.push(walker.currentNode as Text);
    const firstIndex = texts.findIndex((t) => t.data.trim());
    const lastIndex = texts.findLastIndex((t) => t.data.trim());
    texts.forEach((t, index) => {
      if (firstIndex === -1 || index < firstIndex || index > lastIndex) t.data = "";
    });
    if (firstIndex !== -1) {
      texts[firstIndex].data = texts[firstIndex].data.replace(/^\s+/, "");
      texts[lastIndex].data = texts[lastIndex].data.replace(/\s+$/, "");
    }
  };

  const inlineChildren = (source: Element | Node[], style: InlineStyle = {}): Inline[] => {
    const wrap = parsed.createElement("span");
    if (Array.isArray(source)) source.forEach((n) => wrap.appendChild(n.cloneNode(true)));
    else Array.from(source.childNodes).forEach((n) => wrap.appendChild(n.cloneNode(true)));
    trimEdges(wrap);
    const runs = collectInline(wrap, style);
    return runs.length ? runs : [new TextRun("")];
  };

  const headingLevels: Record<string, (typeof HeadingLevel)[keyof typeof HeadingLevel]> = {
    h1: HeadingLevel.HEADING_1,
    h2: HeadingLevel.HEADING_2,
    h3: HeadingLevel.HEADING_3,
    h4: HeadingLevel.HEADING_4,
    h5: HeadingLevel.HEADING_5,
    h6: HeadingLevel.HEADING_6,
  };

  let orderedListCount = 0;
  let skippedTitle = false;

  const convertList = (list: Element, level: number, closesList: boolean): Block[] => {
    const ordered = list.tagName.toLowerCase() === "ol";
    const instance = ordered ? orderedListCount++ : 0;
    const items = Array.from(list.children).filter((c) => c.tagName.toLowerCase() === "li");
    const blocks: Block[] = [];
    items.forEach((li, index) => {
      const isLastItem = closesList && index === items.length - 1;
      const nested = Array.from(li.children).filter((c) => /^(ul|ol)$/i.test(c.tagName));
      const clone = li.cloneNode(true) as Element;
      clone.querySelectorAll(":scope > ul, :scope > ol").forEach((c) => c.remove());
      blocks.push(
        new Paragraph({
          children: inlineChildren(clone),
          spacing: { after: isLastItem && nested.length === 0 ? 240 : 80 },
          contextualSpacing: false,
          ...(ordered
            ? { numbering: { reference: "article-ordered", level, instance } }
            : { bullet: { level } }),
        })
      );
      nested.forEach((sub, subIndex) => {
        blocks.push(...convertList(sub, Math.min(level + 1, 8), isLastItem && subIndex === nested.length - 1));
      });
    });
    return blocks;
  };

  const convertTable = (table: Element): Block[] => {
    const rows = Array.from(table.querySelectorAll("tr")).filter((tr) => tr.closest("table") === table);
    const columnCount = Math.max(1, ...rows.map((tr) => tr.children.length));
    const headerLine = { style: BorderStyle.SINGLE, size: 8, color: DOCX_COLOR.text };
    const rowLine = { style: BorderStyle.SINGLE, size: 4, color: DOCX_COLOR.line };
    const grid = new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: noBorders,
      rows: rows.map((tr) => {
        const isHeaderRow =
          tr.parentElement?.tagName.toLowerCase() === "thead" ||
          Array.from(tr.children).every((c) => c.tagName.toLowerCase() === "th");
        return new TableRow({
          tableHeader: isHeaderRow,
          cantSplit: true,
          children: Array.from(tr.children).map(
            (cell) =>
              new TableCell({
                width: { size: Math.floor(100 / columnCount), type: WidthType.PERCENTAGE },
                columnSpan: Number(cell.getAttribute("colspan")) || undefined,
                margins: { top: 100, bottom: 100, left: 120, right: 120 },
                shading: isHeaderRow ? { type: ShadingType.CLEAR, color: "auto", fill: "F6F6F6" } : undefined,
                borders: {
                  top: noBorder,
                  left: noBorder,
                  right: noBorder,
                  bottom: isHeaderRow ? headerLine : rowLine,
                },
                children: [
                  new Paragraph({
                    spacing: { after: 0, line: 276 },
                    children:
                      cell.tagName.toLowerCase() === "th" || isHeaderRow
                        ? inlineChildren(cell, { bold: true })
                        : inlineChildren(cell),
                  }),
                ],
              })
          ),
        });
      }),
    });
    return [spacer(120), grid, spacer(280)];
  };

  const boxed = (kind: BoxKind, children: Block[]): Block[] => {
    const style = BOX_STYLES[kind];
    const box = new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: noBorders,
      rows: [
        new TableRow({
          children: [
            new TableCell({
              shading: { type: ShadingType.CLEAR, color: "auto", fill: style.fill },
              margins: { top: 200, bottom: 60, left: 300, right: 300 },
              borders: {
                top: noBorder,
                bottom: noBorder,
                right: noBorder,
                left: style.accent ? { style: BorderStyle.SINGLE, size: 24, color: style.accent } : noBorder,
              },
              children: children.length ? children : [new Paragraph({ children: [] })],
            }),
          ],
        }),
      ],
    });
    return [spacer(style.before), box, spacer(style.after)];
  };

  const boxHeading = (el: Element) =>
    new Paragraph({
      keepNext: true,
      spacing: { before: 0, after: 120 },
      children: inlineChildren(el, { bold: true, size: 26 }),
    });

  const paragraphFor = (el: Element): Block | null => {
    if (!(el.textContent || "").trim()) return null;
    const cls = el.classList;
    if (cls.contains("faq-question")) {
      return new Paragraph({
        keepNext: true,
        spacing: { after: 80 },
        children: inlineChildren(el, { bold: true, size: 23 }),
      });
    }
    if (cls.contains("intro")) {
      return new Paragraph({ spacing: { after: 200, line: 320 }, children: inlineChildren(el, { size: 28 }) });
    }
    if (cls.contains("meta")) {
      return new Paragraph({
        spacing: { after: 360 },
        children: inlineChildren(el, { size: 18, color: DOCX_COLOR.muted }),
      });
    }
    if (cls.contains("legal-disclaimer") || cls.contains("example-disclaimer")) {
      return new Paragraph({
        spacing: { before: 480, after: 160, line: 260 },
        border: { top: { style: BorderStyle.SINGLE, size: 4, color: DOCX_COLOR.line, space: 10 } },
        children: inlineChildren(el, { size: 18, color: DOCX_COLOR.muted }),
      });
    }
    return new Paragraph({ children: inlineChildren(el) });
  };

  const convertBlocks = (parent: Element, inBox = false): Block[] => {
    const blocks: Block[] = [];
    let pendingNodes: Node[] = [];
    const flushInline = () => {
      if (pendingNodes.some((n) => (n.textContent || "").trim())) {
        blocks.push(new Paragraph({ children: inlineChildren(pendingNodes) }));
      }
      pendingNodes = [];
    };

    for (const node of Array.from(parent.childNodes)) {
      if (node.nodeType === Node.TEXT_NODE) {
        pendingNodes.push(node);
        continue;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) continue;
      const el = node as Element;
      const tag = el.tagName.toLowerCase();
      const kind = boxKindOf(el);

      if (kind) {
        flushInline();
        skippedTitle = true;
        blocks.push(...boxed(kind, convertBlocks(el, true)));
      } else if (headingLevels[tag]) {
        flushInline();
        const text = (el.textContent || "").trim();
        if (!skippedTitle && tag === "h1" && text.toLowerCase() === title.toLowerCase()) {
          skippedTitle = true;
          continue;
        }
        skippedTitle = true;
        if (!text) continue;
        blocks.push(
          inBox ? boxHeading(el) : new Paragraph({ heading: headingLevels[tag], children: inlineChildren(el) })
        );
      } else if (tag === "p") {
        flushInline();
        skippedTitle = true;
        const paragraph = paragraphFor(el);
        if (paragraph) blocks.push(paragraph);
      } else if (tag === "ul" || tag === "ol") {
        flushInline();
        skippedTitle = true;
        blocks.push(...convertList(el, 0, true));
      } else if (tag === "blockquote") {
        flushInline();
        skippedTitle = true;
        blocks.push(
          new Paragraph({
            children: inlineChildren(el, { italics: true }),
            indent: { left: 340 },
            spacing: { before: 120, after: 240 },
            border: { left: { style: BorderStyle.SINGLE, size: 18, color: DOCX_COLOR.line, space: 12 } },
          })
        );
      } else if (tag === "table") {
        flushInline();
        skippedTitle = true;
        blocks.push(...convertTable(el));
      } else if (tag === "img" || tag === "hr" || tag === "svg") {
        continue;
      } else if (/^(div|section|article|main|header|footer|aside|figure|figcaption|nav|body)$/.test(tag)) {
        flushInline();
        blocks.push(...convertBlocks(el, inBox));
      } else {
        pendingNodes.push(el);
      }
    }
    flushInline();
    return blocks;
  };

  const body = convertBlocks(parsed.body);
  const headingKeep = { keepNext: true, keepLines: true };

  const doc = new Document({
    creator: "GSC Dashboard",
    title,
    description: article.metaDescription?.trim() || undefined,
    styles: {
      default: {
        document: {
          run: { font: "Calibri", size: 22, color: DOCX_COLOR.text },
          paragraph: { spacing: { after: 160, line: 300 } },
        },
        title: {
          run: { font: "Calibri Light", size: 48, color: DOCX_COLOR.text },
          paragraph: { spacing: { before: 0, after: 240, line: 240 } },
        },
        heading1: {
          run: { font: "Calibri Light", size: 36, bold: false, color: DOCX_COLOR.text },
          paragraph: { spacing: { before: 560, after: 160, line: 260 }, ...headingKeep },
        },
        heading2: {
          run: { font: "Calibri Light", size: 32, bold: false, color: DOCX_COLOR.text },
          paragraph: { spacing: { before: 560, after: 160, line: 260 }, ...headingKeep },
        },
        heading3: {
          run: { font: "Calibri", size: 25, bold: true, color: DOCX_COLOR.text },
          paragraph: { spacing: { before: 400, after: 120, line: 260 }, ...headingKeep },
        },
        heading4: {
          run: { font: "Calibri", size: 23, bold: true, color: DOCX_COLOR.text },
          paragraph: { spacing: { before: 320, after: 100 }, ...headingKeep },
        },
        hyperlink: { run: { color: DOCX_COLOR.text, underline: { type: "single" } } },
      },
    },
    numbering: {
      config: [
        {
          reference: "article-ordered",
          levels: Array.from({ length: 9 }, (_, level) => ({
            level,
            format: LevelFormat.DECIMAL,
            text: `%${level + 1}.`,
            style: { paragraph: { indent: { left: 720 * (level + 1), hanging: 360 } } },
          })),
        },
      ],
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 },
            margin: { top: 1418, bottom: 1418, left: 1418, right: 1418, footer: 567 },
          },
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                tabStops: [{ type: TabStopType.RIGHT, position: 9070 }],
                alignment: AlignmentType.LEFT,
                children: [
                  new TextRun({ text: title, size: 16, color: DOCX_COLOR.footer }),
                  new TextRun({
                    children: ["\t", PageNumber.CURRENT, " / ", PageNumber.TOTAL_PAGES],
                    size: 16,
                    color: DOCX_COLOR.footer,
                  }),
                ],
              }),
            ],
          }),
        },
        children: [
          new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun(title)] }),
          ...(body.length ? body : [new Paragraph({ children: [new TextRun("Kein Inhalt.")] })]),
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  triggerDownload(`${fileBaseName(article)}.docx`, blob);
}
