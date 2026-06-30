# Design System Master File

> **LOGIC:** When building a specific page, first check `design-system/pages/[page-name].md`.
> If that file exists, its rules **override** this Master file.
> If not, strictly follow the rules below.

---

**Project:** Mobile Planet
**Generated:** 2026-06-30 17:41:29
**Category:** E-commerce

---

## Global Rules

### Color Palette

| Role | Hex | CSS Variable |
|------|-----|--------------|
| Primary | `#15803D` | `--color-primary` |
| On Primary | `#FFFFFF` | `--color-on-primary` |
| Secondary | `#22C55E` | `--color-secondary` |
| Accent/CTA | `#0369A1` | `--color-accent` |
| Background | `#F0FDF4` | `--color-background` |
| Foreground | `#14532D` | `--color-foreground` |
| Muted | `#E8F0F1` | `--color-muted` |
| Border | `#BBF7D0` | `--color-border` |
| Destructive | `#DC2626` | `--color-destructive` |
| Ring | `#15803D` | `--color-ring` |

**Color Notes:** Pharmacy green + trust blue

### Typography

- **Heading Font:** Rubik
- **Body Font:** Nunito Sans
- **Mood:** ecommerce, clean, shopping, product, retail, conversion
- **Google Fonts:** [Rubik + Nunito Sans](https://fonts.googleapis.com/css2?family=Nunito+Sans:wght@300;400;500;600;700&family=Rubik:wght@300;400;500;600;700&display=swap)

**CSS Import:**
```css
@import url('https://fonts.googleapis.com/css2?family=Nunito+Sans:wght@300;400;500;600;700&family=Rubik:wght@300;400;500;600;700&display=swap');
```

### Spacing Variables

| Token | Value | Usage |
|-------|-------|-------|
| `--space-xs` | `4px` / `0.25rem` | Tight gaps |
| `--space-sm` | `8px` / `0.5rem` | Icon gaps, inline spacing |
| `--space-md` | `16px` / `1rem` | Standard padding |
| `--space-lg` | `24px` / `1.5rem` | Section padding |
| `--space-xl` | `32px` / `2rem` | Large gaps |
| `--space-2xl` | `48px` / `3rem` | Section margins |
| `--space-3xl` | `64px` / `4rem` | Hero padding |

### Shadow Depths

| Level | Value | Usage |
|-------|-------|-------|
| `--shadow-sm` | `0 1px 2px rgba(0,0,0,0.05)` | Subtle lift |
| `--shadow-md` | `0 4px 6px rgba(0,0,0,0.1)` | Cards, buttons |
| `--shadow-lg` | `0 10px 15px rgba(0,0,0,0.1)` | Modals, dropdowns |
| `--shadow-xl` | `0 20px 25px rgba(0,0,0,0.15)` | Hero images, featured cards |

---

## Component Specs

### Buttons

```css
/* Primary Button */
.btn-primary {
  background: #0369A1;
  color: white;
  padding: 12px 24px;
  border-radius: 8px;
  font-weight: 600;
  transition: all 200ms ease;
  cursor: pointer;
}

.btn-primary:hover {
  opacity: 0.9;
  transform: translateY(-1px);
}

/* Secondary Button */
.btn-secondary {
  background: transparent;
  color: #15803D;
  border: 2px solid #15803D;
  padding: 12px 24px;
  border-radius: 8px;
  font-weight: 600;
  transition: all 200ms ease;
  cursor: pointer;
}
```

### Cards

```css
.card {
  background: #F0FDF4;
  border-radius: 12px;
  padding: 24px;
  box-shadow: var(--shadow-md);
  transition: all 200ms ease;
  cursor: pointer;
}

.card:hover {
  box-shadow: var(--shadow-lg);
  transform: translateY(-2px);
}
```

### Inputs

```css
.input {
  padding: 12px 16px;
  border: 1px solid #E2E8F0;
  border-radius: 8px;
  font-size: 16px;
  transition: border-color 200ms ease;
}

.input:focus {
  border-color: #15803D;
  outline: none;
  box-shadow: 0 0 0 3px #15803D20;
}
```

### Modals

```css
.modal-overlay {
  background: rgba(0, 0, 0, 0.5);
  backdrop-filter: blur(4px);
}

.modal {
  background: white;
  border-radius: 16px;
  padding: 32px;
  box-shadow: var(--shadow-xl);
  max-width: 500px;
  width: 90%;
}
```

---

## Style Guidelines

**Style:** Vibrant & Block-based

**Keywords:** Bold, energetic, playful, block layout, geometric shapes, high color contrast, duotone, modern, energetic

**Best For:** Startups, creative agencies, gaming, social media, youth-focused, entertainment, consumer

**Key Effects:** Large sections (48px+ gaps), animated patterns, bold hover (color shift), scroll-snap, large type (32px+), 200-300ms

### Page Pattern

**Pattern Name:** App Store Style Landing

- **Conversion Strategy:** Show real screenshots. Include ratings (4.5+ stars). QR code for mobile. Platform-specific CTAs.
- **CTA Placement:** Download buttons prominent (App Store + Play Store) throughout
- **Section Order:** 1. Hero with device mockup, 2. Screenshots carousel, 3. Features with icons, 4. Reviews/ratings, 5. Download CTAs

---

## Anti-Patterns (Do NOT Use)

- ❌ Flat design without depth
- ❌ Text-heavy pages

### Additional Forbidden Patterns

- ❌ **Emojis as icons** — Use SVG icons (Heroicons, Lucide, Simple Icons)
- ❌ **Missing cursor:pointer** — All clickable elements must have cursor:pointer
- ❌ **Layout-shifting hovers** — Avoid scale transforms that shift layout
- ❌ **Low contrast text** — Maintain 4.5:1 minimum contrast ratio
- ❌ **Instant state changes** — Always use transitions (150-300ms)
- ❌ **Invisible focus states** — Focus states must be visible for a11y

---

## Pre-Delivery Checklist

Before delivering any UI code, verify:

- [ ] No emojis used as icons (use SVG instead)
- [ ] All icons from consistent icon set (Heroicons/Lucide)
- [ ] `cursor-pointer` on all clickable elements
- [ ] Hover states with smooth transitions (150-300ms)
- [ ] Light mode: text contrast 4.5:1 minimum
- [ ] Focus states visible for keyboard navigation
- [ ] `prefers-reduced-motion` respected
- [ ] Responsive: 375px, 768px, 1024px, 1440px
- [ ] No content hidden behind fixed navbars
- [ ] No horizontal scroll on mobile

---

# Project Addendum — Mobile Planet (overrides + extensions)

> The section above is the skill-generated baseline (ui-ux-pro-max). The rules below are
> **project-specific extensions** required by the spec (bilingual IN store, low-end Android,
> SEO-first). On any conflict, **this addendum wins.**

## A1. Bilingual Typography (English + Marathi / Devanagari)

The store renders in `en` and `mr` (Marathi). Marathi uses the **Devanagari** script, which the
baseline Latin fonts (Rubik / Nunito Sans) do **not** cover.

- **Latin (en):** `Noto Sans` (UI + body) — variable, `font-display: swap`. Pairs metrically with
  Noto Sans Devanagari for consistent rhythm across scripts; strong legibility on cheap panels.
- **Devanagari (mr):** `Noto Sans Devanagari` (variable, `font-display: swap`). Noto guarantees
  full conjunct/matra coverage and avoids tofu (□) glyphs.
- Wire both via `next/font` with `subsets: ['latin']` + `['devanagari']`; expose as CSS vars
  `--font-latin` and `--font-deva`. The `<html lang>` / locale selects the stack; never ship the
  Devanagari font to `en` users (saves ~150–250 KB on the hot path).
- Devanagari has **taller ascenders/descenders** → use `line-height: 1.6–1.75` for `mr` body, and
  do not clamp `mr` headings as tightly as Latin. Test the largest Dynamic Type size.
- Numerals: use **Western Arabic numerals** for prices (₹) in both locales; tabular figures for
  price columns to prevent CLS.

## A2. Performance Budget (low-end Android is the reference device)

Reference device: **₹8–12k Android, 4G/3G, throttled CPU.** Budgets are hard gates, not aspirations.

| Metric | Budget (mobile, p75) |
|--------|----------------------|
| LCP | **≤ 2.5 s** (target 1.8 s) |
| CLS | **≤ 0.1** |
| INP | **≤ 200 ms** |
| TTFB | ≤ 0.8 s |
| JS shipped to a product/listing route (gzip) | **≤ 170 KB** initial |
| Largest image (hero) | ≤ 100 KB, AVIF/WebP, explicit `width`/`height` |
| Web font payload (per locale) | ≤ 2 families, subset, `swap` |

Enforcement: route-level code splitting, RSC by default, `next/image` with `sizes`, no render-blocking
3rd-party JS, virtualize lists ≥ 50 items, skeletons for > 300 ms loads.

## A3. 3D / WebGL / WebGPU Policy (progressive enhancement ONLY)

> Directly governs the `hero-futuristic` (React Three Fiber / WebGPU) component.

1. **3D must never block LCP.** The LCP element is always static HTML/CSS (heading, poster image,
   or product photo). 3D mounts **after** hydration via `next/dynamic({ ssr: false })`.
2. **Capability-gate every 3D scene.** Render 3D only when: device is not `prefers-reduced-motion`,
   not `navigator.connection.saveData`, has enough memory (`deviceMemory ≥ 4`), and the required API
   is present. **WebGPU is absent on most low-end Android** → require a WebGL fallback or a static
   poster; never let a missing renderer break the page.
3. **Always ship a static poster fallback** (the same framing as the 3D scene) so `en`/`mr` SEO crawlers
   and no-GPU devices get a meaningful, indexable hero.
4. **No hotlinked media.** 3D textures/depth maps come from our Cloudinary/S3 bucket via env config,
   never third-party hosts (e.g. `postimg.cc`).
5. Keep the 3D bundle out of the initial chunk; lazy-load `three` and friends.

## A4. E-commerce Trust Patterns (new · refurbished · buyback)

- Each product card/PDP must show a **condition badge**: `New`, `Refurbished` (with grade A/B/C),
  or `Buyback/Exchange`. Use color + icon + text (never color alone).
- Refurbished PDPs: show warranty, grade definition, and real device photos.
- Buyback/exchange flow: instant quote, transparent deductions, pickup info.
- Prices always in **₹ (INR)**, GST-inclusive labelling, EMI hint where relevant.

## A5. Palette note

Baseline generated a green/trust-blue palette ("Pharmacy green"). It is acceptable (green reads as
"value/deals" in Indian retail) but **flagged for review** — a tech-trust blue or a brand accent may
fit a phone store better. Revisit before the visual-design milestone; keep semantic tokens stable.
