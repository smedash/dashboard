import { defineMessages } from "../config";

export const virtualAssistantMessages = defineMessages({
  de: {
    title: "Virtueller Assistent",
    subtitle: "Befrage unseren Website-Content und die Verbesserungsvorschläge",
    welcomeTitle: "Was möchtest du über unseren Content wissen?",
    welcomeText:
      "Ich antworte auf Basis der gecrawlten Seiten aus dem Content-Mapping und der Antworten aus den Verbesserungsvorschlägen und nenne dir jeweils die Quellen.",
    suggestedPrompts: [
      "Wie kann ich eine Kreditkarte bei UBS beantragen?",
      "Was muss ich bei einer Hypothek beachten?",
      "Welche Möglichkeiten gibt es für die Säule 3a?",
      "Wie funktioniert UBS Digital Banking?",
    ],
    inputPlaceholder: "Stelle eine Frage zu unserem Content...",
    send: "Senden",
    stop: "Stoppen",
    newChat: "Neuer Chat",
    searching: "Durchsuche Content...",
    sources: "Quellen",
    sourceContent: "Website",
    sourceVaApproved: "Vorschlag · genehmigt",
    sourceVaDraft: "Vorschlag · Entwurf",
    noSources: "Keine passenden Quellen gefunden",
    errorPrefix: (message: string) => `Fehler: ${message}`,
    unknownError: "Ein unbekannter Fehler ist aufgetreten",
  },
  en: {
    title: "Virtual Assistant",
    subtitle: "Ask questions about our website content and improvement suggestions",
    welcomeTitle: "What would you like to know about our content?",
    welcomeText:
      "I answer based on the crawled pages from the content mapping and the answers from the improvement suggestions, and always cite my sources.",
    suggestedPrompts: [
      "How can I apply for a credit card at UBS?",
      "What should I consider when taking out a mortgage?",
      "What options are there for pillar 3a?",
      "How does UBS Digital Banking work?",
    ],
    inputPlaceholder: "Ask a question about our content...",
    send: "Send",
    stop: "Stop",
    newChat: "New chat",
    searching: "Searching content...",
    sources: "Sources",
    sourceContent: "Website",
    sourceVaApproved: "Suggestion · approved",
    sourceVaDraft: "Suggestion · draft",
    noSources: "No matching sources found",
    errorPrefix: (message: string) => `Error: ${message}`,
    unknownError: "An unknown error occurred",
  },
});
