import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { aiRateLimiter } from "@/lib/rate-limit";
import { FaqCoverageError, findFaqCoverage } from "@/lib/content-mapping/faq-coverage";

export const maxDuration = 120;

const MAX_QUESTIONS = 30;

/** Body: `{ keyword, titleFilter?, faqs }` – sucht im gesamten Content-Mapping nach Antworten auf die FAQs. */
export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { success, resetIn } = aiRateLimiter.check(session.user.id);
  if (!success) {
    return NextResponse.json(
      { error: `Rate limit erreicht. Bitte warte ${resetIn} Sekunden.` },
      { status: 429, headers: { "Retry-After": String(resetIn), "X-RateLimit-Remaining": "0" } }
    );
  }

  try {
    const body = (await request.json()) as {
      keyword?: string;
      titleFilter?: string;
      faqs?: Array<{ question?: string }>;
    };
    const keyword = body.keyword?.trim() ?? "";
    const titleFilter = body.titleFilter?.trim() || keyword;
    const questions = (Array.isArray(body.faqs) ? body.faqs : [])
      .map((f) => (typeof f?.question === "string" ? f.question.trim() : ""))
      .filter(Boolean)
      .slice(0, MAX_QUESTIONS);

    if (!keyword || questions.length === 0) {
      return NextResponse.json({ error: "Keyword und FAQs sind erforderlich" }, { status: 400 });
    }

    const { results, scope } = await findFaqCoverage({ keyword, titleFilter, questions });
    const found = results.filter((r) => r.status === "found").length;
    const partial = results.filter((r) => r.status === "partial").length;
    const summary = {
      total: results.length,
      found,
      partial,
      missing: results.length - found - partial,
      coverage: Math.round((found * 100 + partial * 50) / results.length),
    };

    return NextResponse.json({ results, summary, scope });
  } catch (e) {
    if (e instanceof FaqCoverageError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    console.error("[faq-coverage] Prüfung fehlgeschlagen", e);
    return NextResponse.json({ error: "Fehler bei der Prüfung" }, { status: 500 });
  }
}
