import Image from "next/image";
import Link from "next/link";
import { getMessages } from "@/i18n/server";
import { marketingMessages } from "@/i18n/messages/marketing";
import { SGsuiteMark, SGsuiteWordmark } from "@/components/ui/SGsuiteLogo";
import { LanguageSwitcher } from "@/components/ui/LanguageSwitcher";
import { MarketingIcon } from "./MarketingIcon";
import { MarketingFooter } from "./MarketingFooter";
import { MarketingThemeRoot } from "./MarketingThemeRoot";
import { ThemeSwitcher } from "./ThemeSwitcher";
import { DashboardMockup } from "./DashboardMockup";

function SectionHeading({ eyebrow, title, text }: { eyebrow: string; title: string; text?: string }) {
  return (
    <div className="max-w-3xl mx-auto text-center mb-14">
      <p className="flex items-center justify-center gap-3 text-sm font-medium text-slate-500 dark:text-slate-400 mb-3">
        <span className="h-px w-8 bg-blue-600 dark:bg-blue-400" aria-hidden="true" />
        {eyebrow}
      </p>
      <h2 className="font-brand text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white tracking-tight">{title}</h2>
      {text && <p className="mt-4 text-lg text-slate-600 dark:text-slate-400">{text}</p>}
    </div>
  );
}

export async function MarketingHome() {
  const t = await getMessages(marketingMessages);
  const navLinks = [
    { href: "#vorteile", label: t.nav.benefits },
    { href: "#features", label: t.nav.features },
    { href: "#schnittstellen", label: t.nav.integrations },
    { href: "#sicherheit", label: t.nav.security },
    { href: "#mentoring", label: t.nav.mentoring },
    { href: "#faq", label: t.nav.faq },
  ];
  const integrationCategories = [...new Set(t.integrations.items.map((i) => i.category))];

  return (
    <MarketingThemeRoot className="min-h-screen bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300 transition-colors">
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800/80 bg-white/80 dark:bg-slate-950/80 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          <Link href="/" className="flex items-center gap-2.5 text-slate-900 dark:text-white" aria-label="SGsuite">
            <SGsuiteMark className="w-8 h-8" />
            <SGsuiteWordmark className="text-2xl" />
          </Link>
          <nav className="hidden md:flex items-center gap-7 text-sm">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors"
              >
                {link.label}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-3">
            <ThemeSwitcher />
            <LanguageSwitcher />
            <Link
              href="/login"
              className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors"
            >
              {t.nav.login}
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden">
          <div
            className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(37,99,235,0.10),transparent_60%)] dark:bg-[radial-gradient(ellipse_at_top,rgba(37,99,235,0.18),transparent_60%)]"
            aria-hidden="true"
          />
          <div className="relative max-w-7xl mx-auto px-4 sm:px-6 pt-20 pb-24 lg:pt-28 grid lg:grid-cols-2 gap-14 items-center">
            <div>
              <p className="flex items-center gap-3 text-sm font-medium text-slate-500 dark:text-slate-400">
                <span className="h-px w-8 bg-blue-600 dark:bg-blue-400" aria-hidden="true" />
                {t.hero.eyebrow}
              </p>
              <h1 className="mt-6 font-brand text-4xl sm:text-5xl lg:text-6xl font-bold text-slate-900 dark:text-white tracking-tight leading-[1.05]">
                {t.hero.title}{" "}
                <span className="bg-gradient-to-r from-blue-600 to-emerald-500 dark:from-blue-400 dark:to-emerald-400 bg-clip-text text-transparent">
                  {t.hero.titleAccent}
                </span>
              </h1>
              <p className="mt-6 text-lg text-slate-600 dark:text-slate-400 max-w-xl">{t.hero.text}</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link
                  href="/login"
                  className="px-6 py-3 font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors"
                >
                  {t.hero.primaryCta}
                </Link>
                <a
                  href="#features"
                  className="px-6 py-3 font-semibold text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800/60 rounded-lg transition-colors"
                >
                  {t.hero.secondaryCta}
                </a>
                <Image
                  src="/gdpr-ssl-secure-site.webp"
                  alt={t.hero.trustBadgeAlt}
                  width={84}
                  height={48}
                  className="h-12 w-auto self-center brightness-0 opacity-70 dark:invert dark:opacity-80"
                />
                <Image
                  src="/cloudflare-logo.webp"
                  alt={t.hero.cloudflareAlt}
                  width={352}
                  height={120}
                  className="h-7 w-auto self-center brightness-0 opacity-70 dark:invert dark:opacity-80"
                />
              </div>
              <p className="mt-5 text-sm text-slate-500">{t.hero.note}</p>
            </div>
            <DashboardMockup t={t.mockup} />
          </div>
        </section>

        <section className="border-y border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/40">
          <dl className="max-w-7xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-2 md:grid-cols-4 gap-8">
            {t.stats.map((stat) => (
              <div key={stat.label} className="text-center">
                <dt className="sr-only">{stat.label}</dt>
                <dd className="font-brand text-4xl font-bold text-slate-900 dark:text-white">{stat.value}</dd>
                <dd className="mt-1 text-sm text-slate-600 dark:text-slate-400">{stat.label}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section id="vorteile" className="scroll-mt-20 max-w-7xl mx-auto px-4 sm:px-6 py-24">
          <SectionHeading eyebrow={t.benefits.eyebrow} title={t.benefits.title} text={t.benefits.text} />
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {t.benefits.items.map((item) => (
              <div
                key={item.title}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 shadow-sm dark:shadow-none p-6 hover:border-blue-500/40 transition-colors"
              >
                <div className="w-11 h-11 rounded-xl bg-blue-500/10 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-5">
                  <MarketingIcon name={item.icon} className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{item.title}</h3>
                <p className="mt-2 text-slate-600 dark:text-slate-400 leading-relaxed">{item.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="features" className="scroll-mt-20 bg-slate-50 dark:bg-slate-900/40 border-y border-slate-200 dark:border-slate-800/80">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-24">
            <SectionHeading eyebrow={t.features.eyebrow} title={t.features.title} text={t.features.text} />
            <div className="space-y-8">
              {t.features.groups.map((group) => (
                <div
                  key={group.id}
                  className="grid lg:grid-cols-[280px_1fr] gap-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60 shadow-sm dark:shadow-none p-6 sm:p-8"
                >
                  <div>
                    <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-blue-600 to-blue-500 text-white flex items-center justify-center mb-4">
                      <MarketingIcon name={group.icon} className="w-6 h-6" />
                    </div>
                    <h3 className="font-brand text-2xl font-bold text-slate-900 dark:text-white">{group.title}</h3>
                    <p className="mt-2 text-slate-600 dark:text-slate-400">{group.intro}</p>
                  </div>
                  <ul className="grid sm:grid-cols-2 gap-x-8 gap-y-5">
                    {group.items.map((item) => (
                      <li key={item.title} className="flex gap-3">
                        <MarketingIcon name="check" className="w-5 h-5 mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        <div>
                          <p className="font-semibold text-slate-900 dark:text-white">{item.title}</p>
                          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{item.text}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-24">
          <SectionHeading eyebrow={t.steps.eyebrow} title={t.steps.title} />
          <ol className="grid md:grid-cols-3 gap-6">
            {t.steps.items.map((step, i) => (
              <li
                key={step.title}
                className="relative rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 shadow-sm dark:shadow-none p-6"
              >
                <span className="font-brand text-5xl font-bold text-blue-500/30">0{i + 1}</span>
                <h3 className="mt-3 text-lg font-semibold text-slate-900 dark:text-white">{step.title}</h3>
                <p className="mt-2 text-slate-600 dark:text-slate-400 leading-relaxed">{step.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="schnittstellen" className="scroll-mt-20 bg-slate-50 dark:bg-slate-900/40 border-y border-slate-200 dark:border-slate-800/80">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-24">
            <SectionHeading eyebrow={t.integrations.eyebrow} title={t.integrations.title} text={t.integrations.text} />
            <div className="space-y-10">
              {integrationCategories.map((category) => (
                <div key={category}>
                  <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.15em] text-slate-500 mb-4">
                    <MarketingIcon name="plug" className="w-4 h-4" />
                    {category}
                  </h3>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {t.integrations.items
                      .filter((item) => item.category === category)
                      .map((item) => (
                        <div
                          key={item.name}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60 shadow-sm dark:shadow-none p-5"
                        >
                          <p className="font-semibold text-slate-900 dark:text-white">{item.name}</p>
                          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{item.text}</p>
                        </div>
                      ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="sicherheit" className="scroll-mt-20 max-w-7xl mx-auto px-4 sm:px-6 py-24">
          <SectionHeading eyebrow={t.security.eyebrow} title={t.security.title} text={t.security.text} />
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {t.security.items.map((item) => (
              <div
                key={item.title}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 shadow-sm dark:shadow-none p-6"
              >
                <div className="w-11 h-11 rounded-xl bg-emerald-500/10 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-5">
                  <MarketingIcon name={item.icon} className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{item.title}</h3>
                <p className="mt-2 text-slate-600 dark:text-slate-400 leading-relaxed">{item.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section
          id="mentoring"
          className="scroll-mt-20 relative overflow-hidden border-t border-slate-200 dark:border-slate-800/80 bg-gradient-to-b from-blue-50/60 to-white dark:from-blue-950/20 dark:to-slate-950"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-24">
            <SectionHeading eyebrow={t.mentoring.eyebrow} title={t.mentoring.title} text={t.mentoring.text} />
            <div className="grid md:grid-cols-3 gap-6">
              {t.mentoring.offers.map((offer) => (
                <div
                  key={offer.title}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 shadow-sm dark:shadow-none p-6"
                >
                  <div className="w-11 h-11 rounded-xl bg-blue-500/10 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-5">
                    <MarketingIcon name={offer.icon} className="w-6 h-6" />
                  </div>
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{offer.title}</h3>
                  <p className="mt-2 text-slate-600 dark:text-slate-400 leading-relaxed">{offer.text}</p>
                </div>
              ))}
            </div>

            <h3 className="mt-16 mb-6 text-center text-sm font-semibold uppercase tracking-[0.15em] text-slate-500">
              {t.mentoring.expertsTitle}
            </h3>
            <div className="grid lg:grid-cols-2 gap-6">
              {t.mentoring.experts.map((expert) => (
                <article
                  key={expert.name}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 shadow-sm dark:shadow-none p-6 sm:p-8 hover:border-blue-500/40 transition-colors"
                >
                  <div className="flex items-center gap-4">
                    <Image
                      src={expert.image}
                      alt={expert.name}
                      width={200}
                      height={200}
                      className="w-16 h-16 shrink-0 rounded-full object-cover ring-2 ring-blue-500/30 ring-offset-2 ring-offset-white dark:ring-offset-slate-900"
                    />
                    <div>
                      <p className="font-brand text-xl font-bold text-slate-900 dark:text-white">{expert.name}</p>
                      <p className="mt-0.5 text-sm text-blue-700 dark:text-blue-300">{expert.role}</p>
                    </div>
                  </div>
                  <p className="mt-5 text-slate-600 dark:text-slate-400 leading-relaxed">{expert.bio}</p>
                  <ul className="mt-5 flex flex-wrap gap-2">
                    {expert.tags.map((tag) => (
                      <li
                        key={tag}
                        className="rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3 py-1 text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        {tag}
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="faq" className="scroll-mt-20 bg-slate-50 dark:bg-slate-900/40 border-y border-slate-200 dark:border-slate-800/80">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 py-24">
            <SectionHeading eyebrow={t.faq.eyebrow} title={t.faq.title} />
            <div className="space-y-3">
              {t.faq.items.map((item) => (
                <details
                  key={item.q}
                  className="group rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60 px-5 py-4 open:border-blue-500/40"
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-slate-900 dark:text-white">
                    {item.q}
                    <span className="text-slate-500 transition-transform group-open:rotate-45 text-xl leading-none">+</span>
                  </summary>
                  <p className="mt-3 text-slate-600 dark:text-slate-400 leading-relaxed">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-24">
          <div className="relative overflow-hidden rounded-3xl border border-blue-500/30 bg-gradient-to-br from-blue-600/10 via-white to-emerald-600/10 dark:from-blue-600/25 dark:via-slate-900 dark:to-emerald-600/10 px-6 py-16 text-center">
            <h2 className="font-brand text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white tracking-tight">{t.cta.title}</h2>
            <p className="mt-4 text-lg text-slate-700 dark:text-slate-300">{t.cta.text}</p>
            <Link
              href="/login"
              className="mt-8 inline-block px-8 py-3.5 font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors"
            >
              {t.cta.button}
            </Link>
          </div>
        </section>
      </main>

      <MarketingFooter />
    </MarketingThemeRoot>
  );
}
