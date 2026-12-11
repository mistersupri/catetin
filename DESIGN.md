# Catetin: design direction

Source: the owner's reference screenshots (Indonesian money tracker, mobile). Taken as a visual direction, not copied: no third-party name, logo or copy.
Wordmark: text only ("catetin"), a placeholder until a real logo is supplied.

Dial: ENERGY 1 / RHYTHM 2 / MOTION 1
Reason: a daily-use finance tool. Calm and legible beats expressive; pages differ in composition (hero numbers, lists, forms) but share one shell; motion only for sheets and state feedback.

## Palette (core 2 + accent, neutrals excluded)
- Primary blue `#1556d8`: the single brand color (actions, active nav, focus). White on it is 6.4:1.
- Ink navy `#0e1a33`: text and headings. Reason: reference uses navy, not black, which keeps large numbers soft.
- Accent: none beyond semantic colors. Income green `#08795a`, expense red `#d92d3a`, warning amber, used only to carry money meaning.
- Surfaces: white page, `#f1f5fb` tinted panels (stat rows, tiles), `#e3e9f2` hairline borders. Reason: reference separates with tint and hairlines, not shadows.

## Type
Plus Jakarta Sans (variable). Reason: geometric, friendly numerals close to the reference; tabular numbers for all money.
Page titles 28px/800, section titles 16px/700, body 15px, meta 12-13px muted.

## Shape
Cards `rounded-2xl`, inputs/tiles `rounded-xl`, primary sheet CTA and chips `rounded-full`, segmented tabs `rounded-xl`. Reason: radius varies by role (container / control / action), never one radius everywhere.
No shadows except the floating "+" button (elevation marks it as the one primary action). No blur, no glow, no gradients.

## Icons
Lucide, always with a relevant meaning (utensils for food, car for transport, plane for holiday...), in a `#f1f5fb` rounded tile with blue stroke. Emoji are not used as UI icons.

## Components
shadcn/ui (new-york style, Radix primitives), hand-authored in `apps/web/src/components/ui`, themed through CSS variables in `index.css`.

## Identity motif
The big rounded amount: a hero number (28-36px, 800) over a tinted stat row, repeated on Beranda, Anggaran, Investasi and the entry sheet.
