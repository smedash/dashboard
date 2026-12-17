"use client";

import { useMessages } from "@/i18n/I18nProvider";
import { commonMessages } from "@/i18n/messages/common";
import { MARKETING_THEME_COOKIE } from "./theme";

export function ThemeSwitcher() {
  const t = useMessages(commonMessages);

  const toggle = (event: React.MouseEvent<HTMLButtonElement>) => {
    const root = event.currentTarget.closest("[data-marketing-theme-root]");
    if (!root) return;
    const next = root.classList.toggle("light") ? "light" : "dark";
    document.cookie = `${MARKETING_THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={t.toggleTheme}
      title={t.toggleTheme}
      className="flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
    >
      <svg
        viewBox="0 0 24 24"
        className="w-[18px] h-[18px] dark:hidden"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z" />
      </svg>
      <svg
        viewBox="0 0 24 24"
        className="w-[18px] h-[18px] hidden dark:block"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M12 17a5 5 0 100-10 5 5 0 000 10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4" />
      </svg>
    </button>
  );
}
