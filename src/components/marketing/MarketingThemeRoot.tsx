import { cookies } from "next/headers";
import { isMarketingTheme, MARKETING_THEME_COOKIE } from "./theme";

/** Ohne gespeicherte Wahl folgt das Theme der Systemeinstellung; das Skript läuft vor dem ersten Paint. */
const SYSTEM_THEME_SCRIPT = `try{if(matchMedia("(prefers-color-scheme: light)").matches)document.currentScript.parentElement.classList.add("light")}catch(e){}`;

export async function MarketingThemeRoot({ className, children }: { className: string; children: React.ReactNode }) {
  const stored = (await cookies()).get(MARKETING_THEME_COOKIE)?.value;
  const theme = isMarketingTheme(stored) ? stored : null;

  return (
    <div
      data-marketing-theme-root=""
      className={theme === "light" ? `light ${className}` : className}
      suppressHydrationWarning
    >
      {!theme && <script dangerouslySetInnerHTML={{ __html: SYSTEM_THEME_SCRIPT }} />}
      {children}
    </div>
  );
}
