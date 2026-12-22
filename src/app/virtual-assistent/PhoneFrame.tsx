/** Smartphone-Mockup ab Tablet-Breite; auf echten Handys füllt der Inhalt den Bildschirm. */
export function PhoneFrame({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="flex min-h-dvh items-center justify-center bg-gradient-to-br from-slate-100 via-slate-200 to-slate-300 sm:p-8"
      style={{ colorScheme: "light" }}
    >
      <div className="relative h-dvh w-full sm:h-[min(860px,calc(100dvh-4rem))] sm:w-[400px] sm:rounded-[3.25rem] sm:bg-slate-900 sm:p-3 sm:shadow-2xl sm:shadow-slate-900/30 sm:ring-1 sm:ring-slate-950/20">
        <div className="absolute -left-[3px] top-28 hidden h-8 w-[3px] rounded-l bg-slate-800 sm:block" />
        <div className="absolute -left-[3px] top-44 hidden h-14 w-[3px] rounded-l bg-slate-800 sm:block" />
        <div className="absolute -left-[3px] top-[15.5rem] hidden h-14 w-[3px] rounded-l bg-slate-800 sm:block" />
        <div className="absolute -right-[3px] top-48 hidden h-20 w-[3px] rounded-r bg-slate-800 sm:block" />

        <div className="relative flex h-full flex-col overflow-hidden bg-white sm:rounded-[2.6rem]">
          <div className="relative hidden h-12 shrink-0 items-center justify-between px-8 pt-1 text-[13px] font-semibold text-slate-900 sm:flex">
            <span>9:41</span>
            <div className="absolute left-1/2 top-2.5 h-7 w-28 -translate-x-1/2 rounded-full bg-black" />
            <div className="flex items-center gap-1.5">
              <svg className="h-3 w-4" viewBox="0 0 17 12" fill="currentColor" aria-hidden>
                <rect x="0" y="8" width="3" height="4" rx="0.8" />
                <rect x="4.5" y="5.5" width="3" height="6.5" rx="0.8" />
                <rect x="9" y="3" width="3" height="9" rx="0.8" />
                <rect x="13.5" y="0" width="3" height="12" rx="0.8" />
              </svg>
              <svg className="h-3 w-4" viewBox="0 0 16 12" fill="currentColor" aria-hidden>
                <path d="M8 2.2c2.3 0 4.4.9 6 2.4l1.1-1.2A10.3 10.3 0 0 0 8 .5C5.3.5 2.8 1.5.9 3.4L2 4.6a8.6 8.6 0 0 1 6-2.4Zm0 3.4c1.4 0 2.6.5 3.6 1.4l1.1-1.2A6.8 6.8 0 0 0 8 3.9c-1.8 0-3.4.7-4.7 1.9L4.4 7c1-.9 2.2-1.4 3.6-1.4Zm0 3.4c-.6 0-1.2.2-1.6.6L8 11.5l1.6-1.9c-.4-.4-1-.6-1.6-.6Z" />
              </svg>
              <div className="flex items-center">
                <div className="flex h-3 w-6 items-center rounded-[4px] border border-slate-900/40 p-[1.5px]">
                  <div className="h-full w-4/5 rounded-[2px] bg-slate-900" />
                </div>
                <div className="ml-[1px] h-1 w-[1.5px] rounded-r bg-slate-900/40" />
              </div>
            </div>
          </div>

          <div className="min-h-0 flex-1">{children}</div>

          <div className="hidden h-6 shrink-0 items-center justify-center sm:flex">
            <div className="h-1 w-32 rounded-full bg-slate-900" />
          </div>
        </div>
      </div>
    </div>
  );
}
