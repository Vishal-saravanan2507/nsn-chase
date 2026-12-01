Oops Lane: an entry for the 404 Hackathon on haX.baby.

> **Project vs. Platform:** **Oops Lane** is the project built for this submission; **haX.baby** is the hackathon platform hosting the event.

## Concept & Story

In **Oops Lane** (Cute world), every URL on the site lives in a sunny pastel house. When a visitor hits a missing route, that house has wandered off—and Pintu has wandered out of it without his lunch. His wife Meena chases him down the lane with a frying pan holding a hot ghee dosa. Dodge street obstacles, collect coins to build combos, and stay ahead until Meena catches up for a gentle cartoon *bonk*, a warm hug, and the dosa.

## Tech Stack

- Vanilla HTML5, CSS custom properties, and native ES modules (no framework, no build step, no runtime dependencies)
- Canvas 2D pseudo-3D runner with pre-allocated object pools
- Web Audio API procedural sound effects and pentatonic loop (silent by default)
- Inline SVG illustrations and procedural Canvas art (zero external images or font requests)
- No service worker (ensures missing URLs are never turned into cached `200` responses)

## Local Run

Start the static 404-aware local server (default port `8788`):

```bash
node scripts/serve.js
```

Or run on port `3000`:

```bash
npm run dev
```

Open:
- `http://localhost:8788/` (`200 OK`) — Oops Lane Post Office
- `http://localhost:8788/about/` (`200 OK`) — About Oops Lane
- `http://localhost:8788/lost-house` (`404 Not Found`) — Oops Lane 404 runner
- `http://localhost:8788/deep/lost/page` (`404 Not Found`) — Nested 404 route

## 404 Routing & Hosting Setup

Both **Netlify** (primary) and **Cloudflare Pages** natively serve `/404.html` with an actual **HTTP 404** status code for any unmatched path when no SPA rewrite rule exists:

- `netlify.toml` contains only `publish = "."` — no `/* /index.html 200` fallback and no `_redirects` file.
- `_headers` enforces a strict Content Security Policy (`default-src 'self'`), `X-Content-Type-Options: nosniff`, and `Referrer-Policy: strict-origin-when-cross-origin`.
- All CSS and JS links in `404.html` use **root-absolute** paths (`/css/style.css`, `/js/main.js`) so deeply nested missing paths like `/deep/lost/page` load assets cleanly.
- No service worker is registered so offline/cache interception can never mask a `404` status as `200`.

## Verification & Tests

Run the fairness unit test suite (fuzzes 5,000 generated chunks across tiers 1–4 and speeds `16`–`44` with a reachability search):

```bash
node tests/fairness.test.js
```

Verify live HTTP status codes, root-absolute assets, and attribution rules against a running server (local or deployed URL):

```bash
./scripts/check-404.sh http://localhost:8788
./scripts/check-404.sh https://your-site.netlify.app
```

## Controls

- **Keyboard:** `ArrowLeft` / `ArrowRight` or `A` / `D` to switch lanes, `ArrowUp` / `W` / `Space` to jump, `ArrowDown` / `S` to slide, `P` or `Escape` to pause.
- **Touch:** Swipe left/right/up/down on the canvas (`touch-action: none` prevents page scrolling), or tap the on-screen touch arrows.
- **Secret interaction:** Type `dosa` anywhere or tap/activate Meena's frying pan button 3 times on the start card to reveal her secret recipe note and unlock the golden pan sticker.

## Accessibility Notes

- Semantic `<header>`, `<main>`, `<footer>`, skip link, single `<h1>`, and 3px `:focus-visible` outlines.
- Plain-language 404 explanation, permanent `<a href="/">Go to homepage</a>` escape, conditional **Go back** button, optional fuzzy route suggestion (`Did you mean /about/?`), and `<noscript>` fallback.
- Audio is silent by default and starts only after clicking the `Sound` toggle (`aria-pressed`).
- `prefers-reduced-motion: reduce` automatically enables **Chill mode**, disables camera shake, parallax, and bobbing, and trims particles.
- Canvas exposes `role="img"` with dynamic `aria-label` plus an `aria-live="polite"` status region for combos, stumbles, power-ups, tiers, missions, and run end.
- Full UI and speech switcher for English (`EN`), Tamil (`தமிழ்`), and Hindi (`हिन्दी`).

## Credits & Licences

- **Oops Lane** source code and procedural art: [MIT License](./LICENSE).
- Typography: system rounded UI and regional sans fallbacks (`ui-rounded`, `Segoe UI`, `Noto Sans Tamil`, `Noto Sans Devanagari`, `system-ui`).

## Hackathon details

- **Event:** 404 Hackathon
- **Platform:** haX.baby
- **World:** Cute
- **Team:** [TEAM NAME]
- **Submission date:** 30 Nov 2026

## AI disclosure

Built with [LIST EVERY AI TOOL I USED] for [WHAT EACH HELPED WITH]. Concept direction, selection, testing and review by [TEAM NAMES].
