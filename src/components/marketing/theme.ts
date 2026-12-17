export const MARKETING_THEME_COOKIE = "marketing-theme";

export type MarketingTheme = "light" | "dark";

export function isMarketingTheme(value: unknown): value is MarketingTheme {
  return value === "light" || value === "dark";
}
