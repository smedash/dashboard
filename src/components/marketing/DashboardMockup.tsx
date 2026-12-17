"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { marketingMessages } from "@/i18n/messages/marketing";
import { MarketingIcon } from "./MarketingIcon";

type MockupMessages = (typeof marketingMessages)["de"]["mockup"];

const KPI_BASE = [48.2, 1.9, 2.5, 8.4];
const KPI_FORMAT = [
  (v: number) => `${v.toFixed(1)}K`,
  (v: number) => `${v.toFixed(2)}M`,
  (v: number) => `${v.toFixed(1)}%`,
  (v: number) => v.toFixed(1),
];
const KPI_DELTAS = ["+12.4%", "+8.1%", "+0.3", "-1.2"];
const TASK_BASE = [80, 55, 30];
const TICK_MS = 3200;

const CHART_STEP = 25;
const CHART_STEP_MS = 2400;
const CHART_POINTS = 15;
const CHART_DOT_X = 290;
const CHART_TOP = 12;
const CHART_BOTTOM = 72;
const CHART_REVEAL_MS = 1600;
const CHART_INITIAL = [20, 26, 22, 35, 32, 44, 40, 52, 48, 62, 60, 72, 78];

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

function nextChartValue(prev: number) {
  return prev + (Math.random() < 0.35 ? -rand(2, 6) : rand(3, 9));
}

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function usePrefersReducedMotion() {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION_QUERY).matches,
    () => false,
  );
}

function useInView<T extends Element>() {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, inView] as const;
}

function LiveChart({ reduced, active }: { reduced: boolean; active: boolean }) {
  const lineRef = useRef<SVGPathElement>(null);
  const areaRef = useRef<SVGPathElement>(null);
  const clipRef = useRef<SVGRectElement>(null);
  const dotRef = useRef<SVGGElement>(null);
  const state = useRef<{ values: number[]; shift: number; lo: number; hi: number; revealStart: number | null }>(null);

  useEffect(() => {
    if (!state.current) {
      const values = [...CHART_INITIAL];
      while (values.length < CHART_POINTS) values.push(nextChartValue(values[values.length - 1]));
      state.current = { values, shift: 0, lo: Math.min(...values), hi: Math.max(...values), revealStart: null };
    }
    const s = state.current;

    const draw = (reveal: number) => {
      const range = s.hi - s.lo || 1;
      const toY = (v: number) => CHART_BOTTOM - ((v - s.lo) / range) * (CHART_BOTTOM - CHART_TOP);
      const pts: [number, number][] = [];
      for (let i = 0; i < s.values.length; i++) {
        const x = i * CHART_STEP - s.shift;
        if (x >= CHART_DOT_X && pts.length) {
          const [px, py] = pts[pts.length - 1];
          const t = (CHART_DOT_X - px) / (x - px);
          pts.push([CHART_DOT_X, py + (toY(s.values[i]) - py) * t]);
          break;
        }
        pts.push([x, toY(s.values[i])]);
      }
      const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
      lineRef.current?.setAttribute("d", line);
      areaRef.current?.setAttribute("d", `${line} L${CHART_DOT_X} 90 L${pts[0][0].toFixed(1)} 90 Z`);

      const headX = reveal * CHART_DOT_X;
      clipRef.current?.setAttribute("width", (headX + 30).toFixed(1));
      let headY = pts[pts.length - 1][1];
      for (let i = 1; i < pts.length; i++) {
        if (pts[i][0] >= headX) {
          const [ax, ay] = pts[i - 1];
          const [bx, by] = pts[i];
          headY = ay + (by - ay) * ((headX - ax) / (bx - ax || 1));
          break;
        }
      }
      dotRef.current?.setAttribute("transform", `translate(${headX.toFixed(1)} ${headY.toFixed(1)})`);
    };

    if (reduced) {
      draw(1);
      return;
    }
    if (!active) return;

    let raf = 0;
    let last = performance.now();
    if (s.revealStart === null) s.revealStart = last;
    const frame = (now: number) => {
      const dt = Math.min(now - last, 100);
      last = now;
      const reveal = easeOut(clamp((now - s.revealStart!) / CHART_REVEAL_MS, 0, 1));
      if (reveal >= 1) {
        s.shift += (dt * CHART_STEP) / CHART_STEP_MS;
        while (s.shift >= CHART_STEP) {
          s.shift -= CHART_STEP;
          s.values.shift();
          s.values.push(nextChartValue(s.values[s.values.length - 1]));
        }
      }
      s.lo += (Math.min(...s.values) - s.lo) * 0.03;
      s.hi += (Math.max(...s.values) - s.hi) * 0.03;
      draw(reveal);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [reduced, active]);

  return (
    <svg viewBox="0 0 300 90" className="w-full h-24" aria-hidden="true">
      <defs>
        <linearGradient id="mk-area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2563EB" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#2563EB" stopOpacity="0" />
        </linearGradient>
        <clipPath id="mk-reveal">
          <rect ref={clipRef} x="-30" y="0" width={CHART_DOT_X + 30} height="90" />
        </clipPath>
      </defs>
      {[25, 50, 75].map((y) => (
        <line key={y} x1="0" x2="300" y1={y} y2={y} className="stroke-slate-200 dark:stroke-slate-700/60" strokeDasharray="3 4" />
      ))}
      <g clipPath="url(#mk-reveal)">
        <path ref={areaRef} fill="url(#mk-area)" />
        <path ref={lineRef} fill="none" stroke="#3B82F6" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      </g>
      <g ref={dotRef} transform={`translate(${CHART_DOT_X} ${CHART_TOP})`}>
        <circle r="4" fill="#3B82F6" className="motion-safe:animate-mockup-ping" style={{ transformBox: "fill-box", transformOrigin: "center" }} />
        <circle r="3.5" fill="#3B82F6" className="stroke-white dark:stroke-slate-900" strokeWidth="1.5" />
      </g>
    </svg>
  );
}

export function DashboardMockup({ t }: { t: MockupMessages }) {
  const reduced = usePrefersReducedMotion();
  const [rootRef, inView] = useInView<HTMLDivElement>();
  const active = inView && !reduced;

  const [liveKpis, setKpis] = useState([0, 0, 0, 0]);
  const [flash, setFlash] = useState<boolean[]>([false, false, false, false]);
  const [liveTasks, setTasks] = useState([0, 0, 0]);
  const [liveTyped, setTyped] = useState(0);
  const kpis = reduced ? KPI_BASE : liveKpis;
  const tasks = reduced ? TASK_BASE : liveTasks;
  const typed = reduced ? t.aiText.length : liveTyped;

  useEffect(() => {
    if (reduced) return;
    const start = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      const p = easeOut(clamp((now - start - 300) / 1400, 0, 1));
      setKpis(KPI_BASE.map((v) => v * p));
      if (p < 1) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    const taskTimer = setTimeout(() => setTasks(TASK_BASE), 500);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(taskTimer);
    };
  }, [reduced]);

  useEffect(() => {
    if (reduced || liveTyped >= t.aiText.length) return;
    const timer = setTimeout(() => setTyped((n) => n + 1), liveTyped === 0 ? 1600 : 28);
    return () => clearTimeout(timer);
  }, [reduced, liveTyped, t.aiText.length]);

  useEffect(() => {
    if (!active) return;
    let flashTimer: ReturnType<typeof setTimeout>;
    const interval = setInterval(() => {
      setKpis((prev) => {
        const next = [
          prev[0] + rand(0.1, 0.3),
          prev[1] + rand(0.002, 0.008),
          Math.random() < 0.4 ? clamp(prev[2] + (Math.random() < 0.6 ? 0.1 : -0.1), 2.4, 2.8) : prev[2],
          Math.random() < 0.4 ? clamp(prev[3] + (Math.random() < 0.6 ? -0.1 : 0.1), 7.9, 8.6) : prev[3],
        ];
        setFlash(next.map((v, i) => KPI_FORMAT[i](v) !== KPI_FORMAT[i](prev[i])));
        return next;
      });
      clearTimeout(flashTimer);
      flashTimer = setTimeout(() => setFlash([false, false, false, false]), 700);
      setTasks((prev) => {
        const i = Math.floor(Math.random() * prev.length);
        return prev.map((w, j) => (j !== i ? w : w >= 95 ? rand(15, 30) : Math.min(100, w + rand(6, 14))));
      });
    }, TICK_MS);
    return () => {
      clearInterval(interval);
      clearTimeout(flashTimer);
    };
  }, [active]);

  const labels = [t.clicks, t.impressions, t.ctr, t.position];
  const typing = typed < t.aiText.length;

  return (
    <div ref={rootRef} className="relative motion-safe:animate-mockup-in">
      <div className="absolute -inset-6 bg-blue-600/10 dark:bg-blue-600/20 blur-3xl rounded-full motion-safe:animate-mockup-glow" aria-hidden="true" />
      <div className="relative motion-safe:animate-mockup-float">
        <div className="relative rounded-2xl border border-slate-200 dark:border-slate-700/60 bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl shadow-2xl shadow-slate-300/50 dark:shadow-black/40 p-5">
          <div className="flex items-center gap-1.5 mb-4">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-slate-600" />
            <span className="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-slate-600" />
            <span className="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-slate-600" />
            <span className="ml-auto flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              <span className="relative flex w-1.5 h-1.5">
                <span className="absolute inset-0 rounded-full bg-emerald-500 motion-safe:animate-ping" />
                <span className="relative w-1.5 h-1.5 rounded-full bg-emerald-500" />
              </span>
              Live
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {kpis.map((value, i) => (
              <div
                key={labels[i]}
                className={`rounded-xl border p-3 transition-colors duration-700 motion-safe:animate-mockup-pop ${
                  flash[i]
                    ? "bg-emerald-50 dark:bg-emerald-500/10 border-emerald-300/70 dark:border-emerald-500/40"
                    : "bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700/50"
                }`}
                style={{ animationDelay: `${200 + i * 90}ms` }}
              >
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{labels[i]}</p>
                <p className="text-lg font-semibold tabular-nums text-slate-900 dark:text-white">{KPI_FORMAT[i](value)}</p>
                <p className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">{KPI_DELTAS[i]}</p>
              </div>
            ))}
          </div>

          <div
            className="mt-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/50 p-4 motion-safe:animate-mockup-pop"
            style={{ animationDelay: "550ms" }}
          >
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">{t.trend}</p>
            <LiveChart reduced={reduced} active={inView} />
          </div>

          <div className="mt-3 grid sm:grid-cols-2 gap-3">
            <div
              className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/50 p-4 motion-safe:animate-mockup-pop"
              style={{ animationDelay: "700ms" }}
            >
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">{t.tasks}</p>
              <div className="space-y-2">
                {tasks.map((w, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <span
                      className={`w-2 h-2 shrink-0 rounded-full ${
                        i === 0 ? "bg-emerald-500 dark:bg-emerald-400" : i === 1 ? "bg-blue-500 dark:bg-blue-400" : "bg-slate-400 dark:bg-slate-500"
                      }`}
                    />
                    <span
                      className="h-2 rounded-full bg-slate-200 dark:bg-slate-700 transition-[width] duration-1000 ease-out"
                      style={{ width: `${w}%` }}
                    />
                  </div>
                ))}
              </div>
            </div>
            <div
              className="rounded-xl bg-gradient-to-br from-blue-600/10 to-violet-600/5 dark:from-blue-600/20 dark:to-violet-600/10 border border-blue-500/30 p-4 motion-safe:animate-mockup-pop"
              style={{ animationDelay: "800ms" }}
            >
              <p className="flex items-center gap-1.5 text-xs text-blue-700 dark:text-blue-300 mb-2">
                <MarketingIcon name="sparkles" className={`w-3.5 h-3.5 ${typing ? "motion-safe:animate-pulse" : ""}`} />
                {t.aiSummary}
              </p>
              <p className="relative text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                <span className="invisible">{t.aiText}</span>
                <span className="absolute inset-0">
                  {t.aiText.slice(0, typed)}
                  {typing && <span className="inline-block w-px h-3 -mb-0.5 ml-px bg-current animate-pulse" />}
                </span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
