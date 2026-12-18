# Design notes (read from `design/` screenshots)

Source: 5 browser screenshots of the Figma prototype (file `t1CasqhaoymLAwDXWfApWB`, node 7:53). No Figma MCP access, so values are **measured from pixels** (colours) or **estimated by eye** (fonts, sizes, spacing). Confirm fonts/sizes in Figma's Inspect panel if exact values matter.

## ⚠ Key finding
The design is a **marketing landing page for a fictional studio called "VOIDFORM"** ("Beyond the frame.", "Built to be felt.", "Worlds we've made.", "Let's make something move."). It is **one long scrolling page** with sections 01–07. It contains **no app screens**: no sidebar, Overview, Data Sources, AI Analyst, result card, History or Settings. So it can directly restyle only the **Landing page**. For the app screens it can only supply a *visual language*.

## Screens seen → app mapping
| # | Screenshot | Design section | Maps to |
|---|---|---|---|
| 1 | …120808 | Nav + Hero ("Beyond the frame.", eyebrow, 2 buttons, 3D torus art) | Landing: nav + hero |
| 2 | …120821 | "02 / THE EXPERIENCE": 3 numbered feature cards | Landing: feature highlights |
| 3 | …120830 | "03 / SERVICES": heading left, 3 numbered list rows with arrows right | Landing: How It Works (4 steps) |
| 4 | …120840 | "04 / SELECTED WORK": 2 large image cards (wide + narrow) with mono captions | Landing: Security section (4 layers) in card form; **images not available** |
| 5 | …120852 | "07 / GET IN TOUCH": big heading + form card on purple gradient, footer with logo, links, round social buttons | Landing: closing CTA (Try Demo / Upload) + footer. **The contact form has no app equivalent and will not be built.** |
| – | not provided | Sections 05, 06; Overview, Data Sources, AI Analyst, Result card, History, Settings, mobile | No design: would be derived from this visual language |

## Tokens
**Colours (pixel-measured)**
| Token | Hex | Use |
|---|---|---|
| bg-page | `#080712` | page / hero / footer |
| bg-section | `#0d0a17` | alternate section |
| bg-section-2 | `#100c1b` | services section |
| bg-card | `#120d1f` | cards (≈ `#130e21` on the highlighted card) |
| bg-input | `#100b1b` | inputs / secondary button fill |
| bg-form-card | `#1a1029` | raised card |
| gradient-contact | `#26143d` → `#10091d` (left → right) | closing CTA section |
| border-subtle | `#201831` – `#261f36` | card / nav borders |
| border-strong (hover/featured) | `#624482` | highlighted card border |
| divider | `#281e35` – `#2f263d` | list rows, section lines |
| accent | `#c1aaff` | primary button fill, links, icons |
| accent-deep | `#a98dfe` | end of heading gradient |
| heading gradient | white → `#a98dfe` (on last word: "the frame.") | hero emphasis |
| success dot | mint green (≈ `#6ee7b7`, by eye) | "status" dot beside mono eyebrows |
| text | white; muted ≈ `#b9b5c9` (by eye) | |

**Typography (estimated by eye)**
- Headings: tight-tracked geometric grotesk, ~500 weight, very large (hero ≈ 96–110 px, section ≈ 56–64 px), line-height ≈ 1.0. Candidates: *Instrument Sans / Schibsted Grotesk / Space Grotesk*. **Needs confirmation.**
- Body: Inter-like, 16–18 px, muted colour.
- Eyebrow/labels: uppercase **monospace**, wide letter-spacing, ~11–12 px, accent colour, format `02 / THE EXPERIENCE`. Candidates: *JetBrains Mono / IBM Plex Mono*. **Needs confirmation.**

**Shape / spacing**: max content width ≈ 1420 px with 100 px gutters; section padding ≈ 120 px vertical; cards radius ≈ 12–14 px, 1 px borders; buttons radius ≈ 6–8 px, ~50 px tall; inputs radius ≈ 6 px. Subtle violet glow/gradients; no heavy shadows.

## Component inventory (from design)
Nav bar (logo, 3 links, outlined CTA with ↗) · primary button (lavender fill, dark text, ↗/↘ icon) · secondary button (dark fill, border) · mono eyebrow with status dot · numbered feature card (icon top-left, number top-right) · numbered list row with ↗ arrow and divider lines · image card with mono caption · form card (labelled inputs, textarea, button, fine print) · footer (logo, links, circular icon buttons).

## Prototype interactions
Prototype auto-scrolls as one page; nav links "Studio / Services / Work" and CTAs appear to anchor-scroll. Hover states and transitions are not visible in screenshots → will use a subtle border brighten (`border-strong`) and 150–200 ms transitions.

## Missing from the design (will be designed in this language)
App shell/sidebar, Overview, Data Sources, AI Analyst + result card, History, Settings, charts, SQL panel, loading skeletons, empty/error/toast states, mobile layout.

## Not implemented (proposed)
- VOIDFORM branding/copy/3D artwork: belongs to a different product; will not be used under the InsightFlow name.
- Contact "Project brief" form: no matching feature.
- "Selected work" images: no assets (could be replaced with CSS gradient visuals or supplied art).

## Implemented (decisions)
Fonts (not specified in Figma, so chosen to match the look): **Space Grotesk** headings, **Inter** body, **JetBrains Mono** eyebrows/labels, via `@fontsource-variable`. Tokens live in `client/src/index.css` (`@theme`). The whole app uses this language; the landing page follows the design's section structure (nav, hero, numbered cards, numbered list, closing gradient CTA, footer). VOIDFORM copy/art and the contact form were intentionally not used.
