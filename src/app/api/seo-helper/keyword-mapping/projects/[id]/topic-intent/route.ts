import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { loadProjectTopicGaps } from "@/lib/keyword-map/project-topic-gaps";
import { fetchMissingSearchIntents } from "@/lib/keyword-map/search-intent";
import { requireUser } from "@/lib/keyword-map/server";

export const maxDuration = 300;

/** Pro Anfrage 2 DataForSEO-Requests à 1000 Keywords */
const TOPICS_PER_REQUEST = 2000;

/** Fragt den Search Intent der offenen Topic-Gaps ohne Cache-Eintrag bei DataForSEO Labs ab. */
export async function POST(_request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { error } = await requireUser({ write: true });
  if (error) return error;

  try {
    const { id } = await ctx.params;
    const project = await prisma.keywordMapProject.findUnique({ where: { id }, select: { id: true, countryCode: true, languageCode: true } });
    if (!project) return NextResponse.json({ error: "Projekt nicht gefunden" }, { status: 404 });
    if (!process.env.DATAFORSEO_USERNAME?.trim() || !process.env.DATAFORSEO_PASSWORD?.trim()) {
      return NextResponse.json({ error: "DataForSEO API-Zugangsdaten fehlen" }, { status: 503 });
    }

    const { gaps } = await loadProjectTopicGaps(project);
    const keywords = gaps.filter((g) => g.intent === null).map((g) => g.key);
    return NextResponse.json(await fetchMissingSearchIntents(keywords, project.languageCode, TOPICS_PER_REQUEST));
  } catch (e) {
    console.error("[keyword-mapping/projects/[id]/topic-intent] POST", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "Search Intents konnten nicht geladen werden" }, { status: 500 });
  }
}
