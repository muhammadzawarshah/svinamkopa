# Svinamkopa typography audit

The public home page and `/pricing` share the same implementation. Reviewed the navbar, hero, feature strip, story, gallery (including expanded photos), memories slideshow, pricing, how it works, FAQ (closed and open), closing invitation and footer. Content, image assets, section order and existing responsive grids remain in place.

## Findings and changes

| Area | Previous issue | Result |
| --- | --- | --- |
| Navigation and actions | 10?13px labels at some breakpoints | 15px DM Sans, medium/semibold, at least 44px control height |
| Hero | Mobile heading grew to 66px at 390px, with .85 line height | Fluid 48?80px Cormorant, 1.02 line height; restrained emphasis |
| Section headings | Multiple unrelated sizes and tight line heights | Shared 38?60px fluid scale, weight 500, line height 1.1 |
| Features | 10?11px descriptions, faint colours | 16?18px descriptions and semibold titles, darker olive text |
| Story and gallery | Body size changed inconsistently by breakpoint | Shared 16?18px body scale, 1.7 line height |
| Slideshow | Small controls and inconsistent photo captions | 15px controls, 14px counter, fluid editorial photo caption; phones use the complete caption below the overlapping prints |
| Pricing | Small feature lists, notes and buttons; inconsistent weights | 16?18px descriptions/features, 14px notes, 15px actions, DM Sans prices |
| How it works | Small body copy and inconsistent card headings | Shared body scale and DM Sans card-title tokens |
| FAQ | 14px questions and answers; rotated icon extended the text box | 17?19px medium questions, 16?18px answers, contained icon spacing |
| Closing invitation | Smaller body copy than adjacent sections | Shared heading/body/action scale with existing light-on-photo treatment |
| Footer | Links and legal copy as small as 9?12px | 15px navigation, 14px secondary copy, brighter ivory text |

## Reusable system

`src/styles/typography-tokens.css` defines rem-based fluid sizes, leading, weights, tracking, text colours and text-spacing steps. `src/styles/marketing-typography.css` maps those tokens to semantic section roles. Active marketing type sizes are removed from the old breakpoint styles so small-screen rules cannot silently shrink text again.

Cormorant Garamond is used for editorial headings; DM Sans is used for body, navigation, cards, prices and controls. Shared legacy font aliases now resolve to the same pair. The decorative image-side handwritten note and the separate administration display font are retained. Shared footer typography also applies to wedding pages using that footer. No tenant customizations or backend behaviour are changed.

## Verification

- Chrome at 1440?1000, 1024?900, 768?1024, 390?844 and 320?740.
- Full-page and section captures; checked wrapping, hierarchy and spacing.
- Computed-style checks: loaded font families, minimum 14px text, intended weights, no text clipping or horizontal page overflow.
- Open/close FAQ; mobile/tablet navigation; next/previous slideshow; monthly, yearly and one-off pricing controls.
- Body text on cream: 6.44:1; secondary text on cream: 5.48:1; secondary text on the featured card: 4.83:1; white button text on olive: 5.54:1. Footer secondary text exceeds 4.5:1 even against the brightest gradient endpoint. These are solid-colour calculations, not a blanket accessibility certification for text over photography.
- TypeScript (`npx tsc --noEmit --incremental false`) and targeted ESLint pass.
