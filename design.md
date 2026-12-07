# Student OS — Design Constitution

**Direction:** Editorial Precision Workspace.
Calm, high-density academic and engineering software. The reference discipline is
Linear, Notion, Raycast and Stripe docs — not a landing page, not a dashboard demo.

This document is the authority for every screen. When code and this document
disagree, the code is wrong.

---

## 1. Surfaces

A single warm neutral architectural ramp. No blue-grey, no glass, no ambient blobs.

| Token | Value | Use |
| :--- | :--- | :--- |
| `--bg-canvas` | `#F6F5F1` | Page background |
| `--bg-surface` | `#FFFFFF` | Cards, panels, popovers, sidebar |
| `--bg-subtle` | `#EFEDE7` | Recessed wells, table headers, empty states |
| `--bg-inset` | `#E8E5DD` | Inputs at rest, progress tracks |
| `--border-subtle` | `#E4E1D8` | Every 1px hairline |
| `--border-strong` | `#CFCABD` | Focused inputs, dividers that must read |

Rules:
- Cards are white with a 1px hairline border. No drop-shadow at rest; elevation is optional on hover only.
- Radius scale: `6px` controls, `8px` inputs, `12px` cards, `16px` overlays. Nothing is a pill except status dots and avatars.
- One accent per view. Status colours never decorate — they only report state.

## 2. Accent & status

| Token | Value | Use |
| :--- | :--- | :--- |
| `--accent-primary` | `#0B5B43` | Primary CTAs, active nav, focus rings |
| `--accent-hover` | `#084A36` | Hover / pressed |
| `--accent-soft` | `#E7F1EB` | Tinted selection, active rows |
| `--status-success` | `#177A57` | Completed, verified |
| `--status-warning` | `#9A5B08` | Due soon, attention |
| `--status-danger` | `#A72B24` | Failure, destructive |
| `--status-info` | `#285A8C` | Neutral system information |

Banned: multi-colour gradients, purple-blue glows, rainbow badges, neon rings.

## 3. Typography

- **UI / display:** `Plus Jakarta Sans`, weights 400/500/600/700. Headings use
  `letter-spacing: -0.025em`, roman only — never italic.
- **Technical:** `JetBrains Mono` for metrics, dates, IDs, code, tokens, counts,
  percentages, durations, and keyboard hints. Always `font-variant-numeric: tabular-nums`.
- Scale: 28/20/16/14/13/12 px. Body copy is 14px with 1.55 line-height.
- Text colours: `--text-primary #191C18`, `--text-secondary #535A52`,
  `--text-muted #7F867D`. No text below 12px except mono metadata at 11px.

## 4. Icons

`lucide-react` only, `strokeWidth={1.75}`. Sizes: 16 inline, 18 navigation,
20 section headers, 24 empty states. Never emoji, never two icon families,
never an icon inside a coloured gradient tile.

## 5. Components

- **Buttons:** one filled primary per view. Secondary is white with a hairline.
  Ghost is transparent. Minimum height 36px, 40px on auth/onboarding.
- **Inputs:** white, 1px hairline, 8px radius, 40px height. Focus is a 3px
  accent ring offset by 1px. Labels are 12px medium, sentence case.
- **Cards:** title row, optional mono meta, content. Never an eyebrow pill above
  every heading, never a tracked-uppercase label on every card.
- **Tables:** 12px header in `--text-muted`, 13px rows, 44px row height, hairline
  row separators, right-aligned numerics with tabular figures.
- **Empty states:** one line of what is missing, one primary action, optional
  Hairline figure. No illustration plus badge plus three CTAs.
- **Toasts:** bottom-right, 320px max, neutral surface, left status rule.
  Never block the page, never celebrate with confetti.

## 6. Motion

- GPU properties only: `transform`, `opacity`.
- Duration `140–200ms`, easing `cubic-bezier(0.2, 0.8, 0.2, 1)`.
- No shimmer, float, pulse, ping, orbit, hologram, specular sweep, magnetic
  hover, or decrypting text.
- `prefers-reduced-motion: reduce` removes all of it.

## 7. Hairline figures

`@lucasmarkes/hairline` is reserved for high-signal moments only:

| Moment | Figure |
| :--- | :--- |
| Login / Onboarding | `Relay` — one hub, four branches (Syllabus → Roadmap → Projects → Career) |
| Document ingestion | `Settle` — crooked tiles resolving into a tree |
| MCP laptop bridge | `Laptop` — open laptop on a hinge |
| Empty states | `Drawer`, `Basket`, `Plot`, `Query` |

Every figure sets `--hairline-plate` to the exact parent surface token so the
plate is invisible. On white cards that is `#FFFFFF`; on canvas `#F6F5F1`.

## 8. Hard floor

- WCAG AA contrast (4.5:1 body, 3:1 large) on every surface.
- Visible `:focus-visible` ring on every interactive element.
- Zero horizontal overflow at 375, 390, 768, 1280, 1440.
- No fake metrics, no invented social proof, no fake browser or IDE chrome,
  no "v2.4", no "LIVE WORKSPACE", no fabricated latency.
- Every API failure renders an inline, actionable error with Retry. No silent
  mock fallbacks, no fake success toasts.
- Zero emoji in application chrome.
