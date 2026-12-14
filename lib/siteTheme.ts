export const themeColors = { default: "Taazivo green", forest: "Forest", olive: "Olive", teal: "Dark teal" } as const;
export const themeFonts = { default: "Current storefront", sans: "DM Sans", serif: "Libre Baskerville", system: "System sans-serif" } as const;
export const themeRadii = { default: "Current storefront", compact: "Compact", rounded: "Rounded", pill: "Pill" } as const;

export const defaultSiteTitle = "Taazivo — Fresh Produce, Delivered Tomorrow";
export const defaultSiteDescription = "Fresh fruits and vegetables at fair, market-linked prices with next-day delivery.";

export function normalizeSiteTheme(value: unknown) {
  const theme = value && typeof value === "object" ? value as Record<string, unknown> : {};
  return {
    color: preset(theme.color, themeColors),
    heading: preset(theme.heading, themeFonts),
    body: preset(theme.body, themeFonts),
    radius: preset(theme.radius, themeRadii),
    title: typeof theme.title === "string" ? theme.title.trim().slice(0, 120) : "",
    description: typeof theme.description === "string" ? theme.description.trim().slice(0, 240) : "",
  };
}

function preset<T extends { default: string }>(value: unknown, options: T): keyof T {
  return typeof value === "string" && Object.hasOwn(options, value) ? value as keyof T : "default";
}
