# Fluffy Theme (`فلافي`)

A bold, modern **GoSharry / ThemeMarketplace** storefront theme built for creative agencies, service catalogs, and digital commerce. Features warm off-white surfaces, tactile hard-offset shadows, vibrant coral/violet/sunburst accents, scroll-triggered animations, full RTL/LTR mirroring, and a bilingual Arabic/English experience.

---

## Quick Start

```bash
# From the project root:
npm install
npm run dev
```

Open **http://localhost:3060** in your browser. Use the top preview toolbar to switch pages, locales (`ar` / `en`), and preview viewports, or open **http://localhost:3060/customizer** to edit section settings live.

---

## Available Commands

| Command | Description |
|---|---|
| `npm run dev` | **Local Development** — starts preview server (`http://localhost:3060`), JS bundler watcher, and Tailwind CSS watcher in parallel. |
| `npm run build` | **Production JS Build** — bundles and minifies `assets/js/index.js` → `assets/js/fluffy.js`. |
| `npm run pack` | **Release Packaging** — builds production assets and generates the upload-ready `fluffy.zip`. |
| `npm run pack:sync` | **Sync & Package** — merges `preview/state.json` customizer values into schema defaults and generates `fluffy.zip`. |
| `npm run sync:state` | **Sync State** — merges `preview/state.json` values into section/theme schema defaults. |
| `npm run build:css` | **Tailwind Build** — compiles and minifies `assets/css/src/tailwind.css` → `assets/css/tailwind.css`. |
| `npm run watch:css` | **Tailwind Watch** — watches and recompiles Tailwind CSS upon file changes. |

---

## Project Structure

```text
Fluffy/
├── package.json                        ← NPM configuration, scripts, and dependencies
├── build.mjs                           ← esbuild bundler + zip packager (resolves slug from theme.json → fluffy.js & fluffy.zip)
├── tailwind.config.js                  ← Tailwind CSS theme configuration and token mapping
├── theme.json                          ← Theme manifest, global settings, css_tokens, and header/footer layout slots
├── layout.liquid                       ← Storefront HTML shell, CSS variables, loader, popup & scroll-to-top
├── sections/                           ← Self-contained Liquid sections (each owns its {% schema %})
│   ├── QM-hero.liquid                  ← Tactile hero with collage cards, starburst, chevrons & staggered entrance
│   ├── QM-hero-pages.liquid            ← Inner page hero banner with highlighted heading & decorations
│   ├── QM-marquee.liquid               ← Scrolling marquee ribbon with pill items & dividers
│   ├── QM-marquee-strip.liquid         ← Lightweight marquee strip section
│   ├── QM-about.liquid                 ← Editorial agency statement with inline media capsules & badge
│   ├── QM-services.liquid              ← Services showcase (Grid / Slider, optional bg image/color, grayscale hover)
│   ├── QM-how-we-work.liquid           ← Stepped process/workflow cards
│   ├── QM-selected-work.liquid         ← Selected portfolio works + dashed-border partners marquee
│   ├── QM-values.liquid                ← Core values grid/cards
│   ├── QM-why-us.liquid                ← Competitive advantages & feature highlights
│   ├── QM-team.liquid                  ← Team showcase with service_picker filtering & hover bio reveal
│   ├── QM-pricing.liquid               ← Pricing plans (manual, product, or product + manual features)
│   ├── QM-testimonials.liquid          ← Testimonials carousel (avatar_carousel, staggered_fade_swap & more)
│   ├── QM-faq.liquid                   ← Interactive FAQ accordion with scroll-linked decorative card
│   ├── QM-gallery.liquid               ← Media gallery (manual repeater or portfolio_picker)
│   ├── QM-blog.liquid                  ← Blog articles showcase (Grid / Slider)
│   ├── QM-cta.liquid                   ← Call-to-action banner
│   ├── QM-404.liquid                   ← Fluffy custom 404 section
│   ├── header.liquid                   ← Sticky pill header, search, locale modal, customer auth & cart trigger
│   ├── footer.liquid                   ← Rounded-top footer with newsletter, customizable brand logo, links & payments
│   ├── product-card.liquid             ← Shared product card partial (Mode A item & Mode B lazy-hydrate ID)
│   ├── product-grid.liquid             ← Category catalog & product filtering grid
│   ├── product-detail.liquid           ← Product detail page (gallery, variants, addons, tabs)
│   ├── product-reviews.liquid          ← Product reviews & rating breakdown
│   ├── cart-page.liquid                ← Full API-driven cart page
│   ├── cart-cross-sell.liquid          ← Cart cross-sell recommendations
│   ├── contact-form.liquid             ← Customer & ServiceCatalog inquiry form
│   ├── breadcrumb.liquid               ← Navigation breadcrumbs
│   ├── not-found.liquid                ← Fallback 404 surface
│   └── service-catalog-*.liquid        ← ServiceCatalog surfaces & partials (services, service, team, portfolio, about, category)
├── locales/
│   ├── en.json                         ← English translations
│   └── ar.json                         ← Arabic translations
├── assets/
│   ├── css/                            ← Stylesheets (sharry.css, base.css, theme-tokens.css, tailwind.css, etc.)
│   │   └── src/tailwind.css            ← Tailwind source stylesheet
│   ├── images/                         ← Theme images, badges, SVG logos, and icons
│   └── js/                             ← Source modules (index.js, ui.js, api.js, product-card.js, product-grid.js, etc.)
│       └── fluffy.js                   ← Compiled IIFE bundle (ships in release zip)
└── preview/                            ← Local preview server, mock data, state.json & customizer UI (excluded from zip)
```

**Files shipped in `fluffy.zip`:**
- `theme.json`, `layout.liquid`, `sections/*.liquid`, `locales/*.json`
- `assets/css/*.css` (excluding `src/`)
- `assets/js/*.js` (including compiled `fluffy.js`)
- `assets/images/*`

---

## Design System & CSS Variables

The platform and `layout.liquid` / `theme-tokens.css` inject `:root` tokens built dynamically from `theme.json`:

### Global Theme Tokens

| CSS Variable | `theme.json` ID | Default | Purpose |
|---|---|---|---|
| `--color-primary` / `--gl-primary` | `primary_color` | `#FF6B55` | Primary brand color (Fluffy Coral) |
| `--color-secondary` / `--gl-secondary` | `secondary_color` | `#A58BFA` | Secondary accent color (Fluffy Violet) |
| `--color-discrimination` | `discrimination` | `#F7D84B` | Highlight / badge color (Fluffy Sunburst Yellow) |
| `--text-color` / `--gl-text` | `text_color` | `#171717` | Primary text & tactile border/shadow color |
| `--text-color-secondary` | `text_secondary` | `#FFFFFF` | Contrast text color |
| `--color-background` / `--gl-bg` | `background_color` | `#F8F6F0` | Main page background color (Warm Off-White) |
| `--color-background-subtle` / `--gl-bg-alt` | `css_tokens` | `#FFFFFF` | Subtle surface background |
| `--color-background-card` | `css_tokens` | `#FFFFFF` | Card surface color |
| `--font-body` | `body_font` | `'Tajawal', sans-serif` | Body & UI typeface |
| `--font-heading` | `heading_font` | `'Tajawal', sans-serif` | Heading typeface |
| `--container` | `container_width` | `1280px` | Maximum container width |

### Global Appearance Features (`layout.liquid`)

- **Global Background:** Supports patterned image or solid color (`background_type`, `background_color`, `background_image`, `background_image_opacity`, `background_blend_mode`, `background_image_style`).
- **Page Loader:** Configurable `loader_style` (`sunburst`, `chevrons`, `orbit`, `bars`, `logo`), `loader_bg_style`, `loader_speed`, and `loader_size`.
- **Promotional Popup:** Configurable modal (`popup_enabled`, `popup_title_*`, `popup_description_*`, `popup_image`, `popup_delay`, `popup_show_once`).
- **Scroll-to-Top Button:** Fluffy pill-style scroll-to-top button controlled via `show_scroll_to_top`.

---

## Sections & Platform Architecture

All storefront sections live in `sections/*.liquid` and follow the GoSharry / ThemeMarketplace contract (`.agent/skills/gosharry-section-builder/references/platform-blueprint.md`):

- **Self-Contained `{% schema %}`:** Each `sections/<slug>.liquid` owns its `{% schema %} ... {% endschema %}` at the bottom of the file, while `header` and `footer` schemas stay in `theme.json`.
- **`keepsuit/liquid` Rules:** Use `{% render 'partial' %}` only (no `{% include %}`, `{% section %}`, or `| raw`), use `!= false` instead of `| default: true` on booleans, avoid `(...)` inside `{% if %}`, and scope DOM/CSS/JS by `section.id`.
- **Custom Colors (`use_custom_colors`):** Place `use_custom_colors` (`default: false`) first in color settings with `"visible_if": "{{ section.settings.use_custom_colors == true }}"` on every color field; fall back to theme CSS tokens when `false`.
- **`visible_if` Expressions:** Use a single `checkbox` or `select` expression (`A op B`); compound `AND`/`OR`, Liquid filters, and `visible_if` inside `repeater` are not supported.
- **Global Product Card Contract:** Every product-rendering section and JS hydrator honors `product_image_fit`, `product_card_bg_style`, `show_quick_view`, `show_quick_add`, `show_wishlist`, and `show_compare`.

### Interactive Actions Contract (`data-gl-action`)

Standardized action triggers handled automatically by `fluffy.js`:

| `data-gl-action` | Action | Required Attributes |
|---|---|---|
| `quick-add` | Add product to cart | `data-product-id`, `data-add-to-cart-url` |
| `wishlist-toggle` | Toggle item in wishlist | `data-product-id`, `data-wishlist-url`, `data-wishlist-index-url` |
| `compare-toggle` | Toggle item in comparison | `data-product-id`, `data-compare-url` |
| `quick-view` | Open modal product quick view | `data-product-id`, `data-product-slug` |

---

## RTL & Localization

- **RTL Detection:** `{% if request.is_rtl %}` or `{% if shop.locale == 'ar' %}`
- **Direction Attribute:** Handled on `<html>` / `<body>` / section roots (`dir="rtl"` / `dir="ltr"`).
- **Translations:** Add any new UI keys to both `locales/ar.json` and `locales/en.json` and render with `| t`.

---

## Production Release & Upload

To prepare a production release for the GoSharry Developer Portal:

```bash
npm run pack
```

This compiles JavaScript bundles (`assets/js/fluffy.js`), validates schemas, and packages `fluffy.zip`. After uploading, run `php artisan theme:sync fluffy` and `php artisan optimize:clear` on the platform if needed.
