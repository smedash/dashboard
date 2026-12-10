import { defineMessages } from "../config";

export const seoHelperVaGapsMessages = defineMessages({
  de: {
    title: "VA Gaps",
    subtitle: "Virtual Assistant Gaps – finde Fragen, die dein Content noch nicht beantwortet",
    keywordLabel: "Keyword oder Thema",
    keywordPlaceholder: "z.B. Hypothek Schweiz, E-Auto, Kreditkarte vergleichen...",
    generating: "Generiere...",
    generate: "Generieren",
    errors: {
      generationFailed: "Fehler bei der Generierung",
      checkFailed: "Fehler bei der Prüfung",
      unknown: "Unbekannter Fehler",
    },
    status: {
      found: "Beantwortet",
      partial: "Teilweise",
      missing: "Fehlt",
    } as Record<string, string>,
    matchTypes: {
      exact: "Exakt",
      similar: "Ähnlich",
      semantic: "Inhaltlich",
      none: "",
    } as Record<string, string>,
    intents: {
      informational: "Informational",
      transactional: "Transactional",
      navigational: "Navigational",
    } as Record<string, string>,
    generatedCount: (n: number) => `${n} FAQs generiert`,
    aiGenerated: "KI-generiert",
    templateBased: "Template-basiert",
    copied: "Kopiert!",
    copyAll: "Alle kopieren",
    questionType: (type: string) => `${type}-Frage`,
    copyQuestion: "Frage kopieren",
    check: {
      title: "URL auf vorhandene Antworten prüfen",
      description: "Prüfe, ob diese Fragen auf einer Seite bereits beantwortet werden",
      urlPlaceholder: "https://www.beispiel.ch/seite",
      mappingPlaceholder: "URL oder Pfad aus dem Content-Mapping",
      checking: "Prüfe...",
      check: "Prüfen",
      sourceLabel: "Inhaltsquelle",
      sourceLive: "Seite live crawlen",
      sourceMapping: "Mapping-Daten verwenden",
      sourceMappingHint:
        "Der Content wird nicht neu geladen, sondern aus dem Content-Mapping gelesen (Stand des letzten Crawls).",
      openMapping: "Zum Content-Mapping →",
      sourceSite: "Gesamtes Content-Mapping",
      sourceSiteHint:
        "Durchsucht alle gecrawlten Seiten, deren Title alle Begriffe des Filters enthält, und zeigt pro Frage, wo sie beantwortet wird.",
      titleFilterLabel: "Title enthält",
      titleFilterPlaceholder: "z.B. Hypothek",
    },
    charts: {
      title: "Auswertung",
      views: { status: "Status", intent: "Suchintention", urls: "Top-URLs" },
    },
    overview: {
      title: "URLs mit Antworten",
      description: "Seiten, auf denen mindestens eine der Fragen ganz oder teilweise beantwortet wird.",
      url: "URL",
      total: "Gesamt",
      totals: (n: number) => `Summe (${n} ${n === 1 ? "URL" : "URLs"})`,
      showQuestions: "Fragen anzeigen",
      perQuestion: "Ergebnis je Frage",
    },
    result: {
      title: "Ergebnis der Prüfung",
      sourceLive: "Geprüft gegen live geladenen Content",
      sourceSite: (filter: string, scanned: number, matched: number) =>
        scanned < matched
          ? `Content-Mapping: ${scanned} von ${matched} Seiten mit „${filter}“ im Title (meiste Impressionen zuerst)`
          : `Content-Mapping: ${scanned} ${scanned === 1 ? "Seite" : "Seiten"} mit „${filter}“ im Title`,
      foundOn: (n: number) => `Beantwortet auf ${n} ${n === 1 ? "Seite" : "Seiten"}:`,
      intro: "Intro",
      similarity: (n: number) => `${n}% Ähnlichkeit`,
      sourceMapping: (date: string | null) =>
        date ? `Geprüft gegen Content-Mapping-Daten vom ${date}` : "Geprüft gegen Content-Mapping-Daten",
      coverage: "Content-Abdeckung",
      confidence: (n: number) => `${n}% Konfidenz`,
      goodCoverage: "Gute Abdeckung!",
      improvementPotential: "Verbesserungspotenzial",
      gapsFound: "Content-Lücken gefunden",
      goodCoverageText:
        "Die meisten relevanten Fragen werden auf der Seite bereits beantwortet. Prüfe die fehlenden Fragen für weiteres Optimierungspotenzial.",
      improvementText:
        "Einige wichtige Fragen werden noch nicht beantwortet. Ergänze den Content um die fehlenden Themen für bessere Rankings.",
      gapsText:
        "Viele wichtige Fragen werden auf der Seite nicht beantwortet. Erwäge, den Content deutlich zu erweitern oder eine FAQ-Sektion hinzuzufügen.",
      todosCopied: "ToDos erfolgreich kopiert",
      copyAsTask: "Als Task kopieren",
      missingAnswers: "Fehlende Antworten:",
      incompleteAnswers: "Unvollständige Antworten:",
      existing: (evidence: string) => `→ Vorhanden: "${evidence}"`,
    },
    task: {
      title: (keyword: string) => `VA Gaps Content-Optimierung: ${keyword}`,
      missingAnswers: (n: number) => `Fehlende Antworten (${n}):`,
      incompleteAnswers: (n: number) => `Unvollständige Antworten (${n}):`,
      extendAnswer: "Antwort erweitern",
      recommendation: "Empfehlung:",
      recommendationImprove: "Ergänze den Content um die fehlenden Themen für bessere Rankings.",
      recommendationExtend: "Erwäge, den Content deutlich zu erweitern oder eine FAQ-Sektion hinzuzufügen.",
    },
    intentLegend: {
      title: "Suchintentionen erklärt",
      informational: "Nutzer sucht Informationen",
      transactional: "Nutzer will kaufen/handeln",
      navigational: "Nutzer sucht bestimmte Seite",
    },
    tips: {
      title: "Tipps zur Verwendung",
      items: [
        "Nutze die FAQs für FAQ-Sektionen auf deinen Landingpages",
        "Erstelle FAQ-Schema-Markup mit dem Schema Generator für Rich Snippets",
        "Beantworte die Fragen ausführlich für bessere Featured Snippet-Chancen",
        "Informational-Fragen eignen sich besonders für Blogbeiträge",
      ],
    },
    empty: {
      title: "VA Gaps finden",
      text: "Gib ein Keyword oder Thema ein, um 20 Fragen zu generieren, die Nutzer einem virtuellen Assistenten stellen würden. Anschliessend prüfst du, welche davon dein Content noch nicht beantwortet.",
    },
  },
  en: {
    title: "VA Gaps",
    subtitle: "Virtual Assistant Gaps – find questions your content doesn't answer yet",
    keywordLabel: "Keyword or topic",
    keywordPlaceholder: "e.g. mortgage Switzerland, electric car, compare credit cards...",
    generating: "Generating...",
    generate: "Generate",
    errors: {
      generationFailed: "Error during generation",
      checkFailed: "Error during the check",
      unknown: "Unknown error",
    },
    status: {
      found: "Answered",
      partial: "Partial",
      missing: "Missing",
    },
    matchTypes: {
      exact: "Exact",
      similar: "Similar",
      semantic: "Semantic",
      none: "",
    },
    intents: {
      informational: "Informational",
      transactional: "Transactional",
      navigational: "Navigational",
    },
    generatedCount: (n: number) => `${n} ${n === 1 ? "FAQ" : "FAQs"} generated`,
    aiGenerated: "AI-generated",
    templateBased: "Template-based",
    copied: "Copied!",
    copyAll: "Copy all",
    questionType: (type: string) => `${type} question`,
    copyQuestion: "Copy question",
    check: {
      title: "Check URL for existing answers",
      description: "Check whether these questions are already answered on a page",
      urlPlaceholder: "https://www.example.com/page",
      mappingPlaceholder: "URL or path from the content mapping",
      checking: "Checking...",
      check: "Check",
      sourceLabel: "Content source",
      sourceLive: "Crawl page live",
      sourceMapping: "Use mapping data",
      sourceMappingHint:
        "The content is not fetched again but read from the content mapping (as of the last crawl).",
      openMapping: "Open content mapping →",
      sourceSite: "Entire content mapping",
      sourceSiteHint:
        "Searches all crawled pages whose title contains every term of the filter and shows where each question is answered.",
      titleFilterLabel: "Title contains",
      titleFilterPlaceholder: "e.g. mortgage",
    },
    charts: {
      title: "Analysis",
      views: { status: "Status", intent: "Search intent", urls: "Top URLs" },
    },
    overview: {
      title: "URLs with answers",
      description: "Pages on which at least one of the questions is fully or partially answered.",
      url: "URL",
      total: "Total",
      totals: (n: number) => `Total (${n} ${n === 1 ? "URL" : "URLs"})`,
      showQuestions: "Show questions",
      perQuestion: "Result per question",
    },
    result: {
      title: "Check result",
      sourceLive: "Checked against live content",
      sourceSite: (filter: string, scanned: number, matched: number) =>
        scanned < matched
          ? `Content mapping: ${scanned} of ${matched} pages with "${filter}" in the title (most impressions first)`
          : `Content mapping: ${scanned} ${scanned === 1 ? "page" : "pages"} with "${filter}" in the title`,
      foundOn: (n: number) => `Answered on ${n} ${n === 1 ? "page" : "pages"}:`,
      intro: "Intro",
      similarity: (n: number) => `${n}% similarity`,
      sourceMapping: (date: string | null) =>
        date ? `Checked against content mapping data from ${date}` : "Checked against content mapping data",
      coverage: "Content coverage",
      confidence: (n: number) => `${n}% confidence`,
      goodCoverage: "Good coverage!",
      improvementPotential: "Room for improvement",
      gapsFound: "Content gaps found",
      goodCoverageText:
        "Most relevant questions are already answered on the page. Review the missing questions for further optimization potential.",
      improvementText:
        "Some important questions are not answered yet. Add the missing topics to your content for better rankings.",
      gapsText:
        "Many important questions are not answered on the page. Consider expanding the content significantly or adding an FAQ section.",
      todosCopied: "To-dos copied successfully",
      copyAsTask: "Copy as task",
      missingAnswers: "Missing answers:",
      incompleteAnswers: "Incomplete answers:",
      existing: (evidence: string) => `→ Existing: "${evidence}"`,
    },
    task: {
      title: (keyword: string) => `VA gaps content optimization: ${keyword}`,
      missingAnswers: (n: number) => `Missing answers (${n}):`,
      incompleteAnswers: (n: number) => `Incomplete answers (${n}):`,
      extendAnswer: "Expand answer",
      recommendation: "Recommendation:",
      recommendationImprove: "Add the missing topics to your content for better rankings.",
      recommendationExtend: "Consider expanding the content significantly or adding an FAQ section.",
    },
    intentLegend: {
      title: "Search intents explained",
      informational: "User is looking for information",
      transactional: "User wants to buy/take action",
      navigational: "User is looking for a specific page",
    },
    tips: {
      title: "Tips for use",
      items: [
        "Use the FAQs for FAQ sections on your landing pages",
        "Create FAQ schema markup with the Schema Generator for rich snippets",
        "Answer the questions in detail for better featured snippet chances",
        "Informational questions are particularly suitable for blog posts",
      ],
    },
    empty: {
      title: "Find VA gaps",
      text: "Enter a keyword or topic to generate 20 questions users would ask a virtual assistant. Then check which of them your content doesn't answer yet.",
    },
  },
});
