/** Cores de evento (espelham o enum EventColor do Prisma). */
export const EVENT_COLORS = [
  "NEUTRAL",
  "PURPLE",
  "ORANGE",
  "GREEN",
  "BLUE",
] as const;

export type EventColorName = (typeof EVENT_COLORS)[number];

/** Classes por cor. Os tons vêm dos tokens `--ev-*` do globals.css (claro e escuro). */
export const EVENT_COLOR_STYLES: Record<
  EventColorName,
  { label: string; card: string; swatch: string }
> = {
  NEUTRAL: {
    label: "Areia",
    card: "bg-ev-neutral text-ev-neutral-fg border-ev-neutral-border",
    swatch: "bg-ev-neutral border-ev-neutral-border",
  },
  PURPLE: {
    label: "Lavanda",
    card: "bg-ev-purple text-ev-purple-fg border-ev-purple-border",
    swatch: "bg-ev-purple border-ev-purple-border",
  },
  ORANGE: {
    label: "Terracota",
    card: "bg-ev-orange text-ev-orange-fg border-ev-orange-border",
    swatch: "bg-ev-orange border-ev-orange-border",
  },
  GREEN: {
    label: "Sálvia",
    card: "bg-ev-green text-ev-green-fg border-ev-green-border",
    swatch: "bg-ev-green border-ev-green-border",
  },
  BLUE: {
    label: "Azul",
    card: "bg-ev-blue text-ev-blue-fg border-ev-blue-border",
    swatch: "bg-ev-blue border-ev-blue-border",
  },
};
