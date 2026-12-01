# Für Leya style guide

Everything lives in one file, `store/assets/theme.css`. Plain CSS, no build step and no
framework. Each page loads it first:

```html
<!-- no webfont CDN: Google Fonts would send every visitor's IP to a third party.
     The system serif and sans stacks in theme.css are used; self-host under assets/ if wanted. -->
<link rel="stylesheet" href="assets/theme.css">
```

## Mood

The look is pretty and soft: rose pink on cream and white, with blush washes (owner,
2026-12-01: "make the ui pretty and pink and cream/white"). The page sits on cream with
blush gradients; rose pink (`#b83a6a`) is the one accent colour, used for actions, links and
prices. Pills for buttons and chips, large rounded cards that lift on hover. Headings use a high-contrast serif (Cormorant Garamond, falling
back to Palatino or Georgia). Body text uses a clean sans (Inter, falling back to system-ui).
Corners are generous, shadows are soft, and space does more work than lines. The motifs are
a petal-shaped dot in the AI badge and the `.ornament` divider (a centred petal between two
"wings"). Use them sparingly.

## Theming

- The tokens sit on `:root`. Dark mode follows `prefers-color-scheme: dark` unless the page
  sets `<html data-theme="light">`. `<html data-theme="dark">` forces dark.
- A theme toggle (in `layout.js`) only needs to set `document.documentElement.dataset.theme`
  to `"light"`, `"dark"`, or remove the attribute to follow the system.
- Flat sketches always sit on `--flat-bg`, which stays near-white in dark mode, because the
  SVG specs are drawn dark-on-white.

### Key tokens

| Token | Use |
|---|---|
| `--bg`, `--bg-tint`, `--surface`, `--surface-2` | Page, tinted sections, cards, raised strips |
| `--ink`, `--ink-soft`, `--muted` | Text: primary, secondary, captions |
| `--line`, `--line-strong` | Hairlines, input borders |
| `--accent`, `--accent-hover`, `--accent-ink` | Plum: primary actions and links (text on accent is `--accent-ink`) |
| `--accent-soft`, `--accent-soft-ink` | Blush wash for selected and hover states |
| `--warning`, `--warning-soft` | Estimate badges and notices |
| `--success*`, `--danger*` | Status |
| `--flat-bg`, `--flat-ink` | Behind flat sketches |
| `--font-display`, `--font-body`, `--font-mono` | Type stacks |
| `--fs-xs` … `--fs-3xl` | Type scale; the display sizes use `clamp()` |
| `--s-1` … `--s-8` | Spacing: 4, 8, 12, 16, 24, 32, 48, 72 px |
| `--r-sm/md/lg/pill`, `--shadow-1/2/3` | Radius and elevation |
| `--gutter` (16px), `--maxw` | Side gutter at phone width, content width |

## Layout

```html
<a class="skip-link" href="#main">Skip to content</a>
<main id="main">
  <section class="section"><div class="container"> … </div></section>
  <section class="section section--tint"><div class="container prose"> … </div></section>
</main>
```

- `.container` gives max width plus the 16px gutter. `.prose` caps the line length.
- `.grid` is an auto-fill card grid (min 200px). `.grid--wide` uses a 280px minimum.
- `.split` puts content and a 360px sidebar side by side from 900px, stacked below that.
  Add `.sticky` to the sidebar.
- `.cluster` is a wrapping row with gaps. `.stack` adds vertical rhythm.
- `.hero`, `.eyebrow`, `.lede`, `.ornament` are for page intros.

```html
<header class="hero container">
  <p class="eyebrow">Made to measure</p>
  <h1>A wardrobe cut for you, priced in the open</h1>
  <span class="ornament" aria-hidden="true"></span>
  <p class="lede">Every piece is made to order at cost plus 40–60%.</p>
</header>
```

## Header and nav

`layout.js` renders this. Below 760px the nav collapses behind the toggle. Toggle
`aria-expanded` on the button and the nav opens.

```html
<header class="site-header">
  <div class="site-header__inner">
    <a class="brand" href="index.html">Petal <span class="brand__amp">&amp;</span> Wing</a>
    <button class="nav__toggle" aria-expanded="false" aria-controls="nav">Menu</button>
    <nav class="nav" id="nav" aria-label="Main">
      <ul class="nav__list">
        <li><a class="nav__link" href="apparel.html" aria-current="page">Apparel</a></li>
        <li><a class="nav__link" href="jewelry.html">Jewelry</a></li>
        <li><a class="nav__link" href="plan.html">Wardrobe plan</a></li>
        <li><a class="nav__link" href="measurements.html">Measurements</a></li>
        <li><a class="nav__link nav__cart" href="cart.html">Bag <span class="nav__count">2</span></a></li>
      </ul>
    </nav>
  </div>
</header>
```

## Buttons

`.btn` is the outlined default. Modifiers are `--primary` (plum), `--soft` (blush wash),
`--ghost` (text only), `--danger`, `--sm`, `--lg`, `--block` and `--icon`. Every size is at
least 44px tall except `--sm` (36px). `[disabled]` or `aria-disabled="true"` dims the button.

```html
<div class="btn-row">
  <button class="btn btn--primary">Add to bag</button>
  <button class="btn">Save to wardrobe</button>
  <button class="btn btn--ghost">Details</button>
  <button class="btn btn--icon" aria-label="Close">&times;</button>
</div>
```

## Chips (filters, options, colour)

Use `aria-pressed="true"` (toggle filters) or `aria-selected` to mark the active chip.
`.chips--scroll` keeps a long filter bar on one line at phone width. `.swatch` takes its
colour from the `--swatch` custom property.

```html
<div class="chips chips--scroll" role="group" aria-label="Category">
  <button class="chip" aria-pressed="true">All <span class="chip__count">96</span></button>
  <button class="chip" aria-pressed="false">Dresses</button>
  <button class="chip" aria-pressed="false"><span class="swatch" style="--swatch:#5a2a4e"></span>Plum</button>
</div>
<span class="chip chip--static">Wool crepe</span>
```

## Cards with a flat-sketch area

The media area is 3:4. A flat sketch goes in `.card__flat` on `--flat-bg`. Insert the SVG
only after it has passed the sanitizer in `lib/images.mjs`. An AI image goes in as an
`<img>` and **must** carry an `.ai-badge`. Add `.is-selected` for pieces already in the
wardrobe.

```html
<a class="card" href="product.html?id=wrap-dress">
  <div class="card__media">
    <div class="card__flat"><!-- sanitized flat SVG --></div>
    <span class="flat-label">Flat sketch</span>
  </div>
  <div class="card__body">
    <h3 class="card__title">Wrap dress</h3>
    <p class="card__meta">Dresses · day to evening</p>
    <div class="card__foot">
      <span class="price"><span class="price__from">from</span><span class="price__amount">$420–$610</span></span>
      <span class="badge badge--estimate">Estimate</span>
    </div>
  </div>
</a>

<!-- with an AI image -->
<div class="card__media">
  <img src="…" alt="Wrap dress in plum crepe, AI visualisation">
  <span class="ai-badge">AI visualisation</span>
</div>
```

A standalone flat (for a configurator or dialog) is `<div class="flat">…svg…</div>`.
`.card--panel` (add `.card--tint` for blush) is a padded, non-media card for sidebars and
summaries.

## Price tag with the estimate badge

Every price is an estimate until a maker quotes, so **always** show `.badge--estimate` (it
prints a ≈ sign) or a `.price__note` next to a price. Use `.price--lg` on configurator pages.

```html
<div class="price price--lg">
  <span class="price__amount">$480–$560</span>
  <span class="badge badge--estimate">Estimate</span>
  <span class="price__note">Cost plus 50%. A planning estimate until your maker confirms in writing.</span>
</div>
```

The other badges are `.badge--accent`, `--success` and `--danger`, or plain `.badge`.

## AI-visualisation badge

This one is required wherever an AI image appears (ground rule). Inside `.card__media` or a
`.figure`, it sits in the top-left corner on its own. Elsewhere it is inline. The dark pill
reads on any image in both themes.

```html
<figure class="figure">
  <img src="…" alt="Tailored blazer in ivory, AI visualisation">
  <span class="ai-badge">AI visualisation</span>
  <figcaption>AI visualisation of the configured piece. The made piece will differ.</figcaption>
</figure>
```

## Form fields

The text size is 16px so iOS does not zoom on focus. Inputs are at least 44px tall. Mark
errors with `aria-invalid="true"` plus `.field__error`.

```html
<div class="field">
  <label class="field__label" for="bust">Bust</label>
  <div class="input-unit">
    <input id="bust" inputmode="decimal" aria-describedby="bust-hint">
    <span class="input-unit__suffix">cm</span>
  </div>
  <span class="field__hint" id="bust-hint">Fullest point, tape level, breathe normally.</span>
</div>

<div class="field__row">
  <div class="field"><label class="field__label" for="metal">Metal</label>
    <select id="metal"><option>Recycled sterling silver</option></select></div>
  <div class="field"><label class="field__label">Quantity</label>
    <div class="qty"><button type="button" aria-label="Fewer">−</button><input type="number" value="1" min="1" aria-label="Quantity"><button type="button" aria-label="More">+</button></div></div>
</div>

<fieldset class="options">
  <legend>Sleeve</legend>
  <label class="option"><input type="radio" name="sleeve" checked><span class="option__box">Long<small>Included</small></span></label>
  <label class="option"><input type="radio" name="sleeve"><span class="option__box">Three-quarter<small>≈ +$12</small></span></label>
</fieldset>

<label class="check"><input type="checkbox"> Save measurements in this browser</label>
```

Use the bare `.input`, `.select` and `.textarea` outside a `.field`.

## Stepper (checkout, guided measurements, order tracking)

Steps are numbered automatically. Mark finished steps with `.is-done` (shown as a ✓) and the
current step with `.is-current` or `aria-current="step"`. The horizontal stepper scrolls at
phone width. Use `.stepper--vertical` with `.stepper__text` for order tracking.

```html
<ol class="stepper">
  <li class="stepper__item is-done">Pieces</li>
  <li class="stepper__item is-current" aria-current="step">Measurements</li>
  <li class="stepper__item">Deposit</li>
</ol>

<ol class="stepper stepper--vertical">
  <li class="stepper__item is-done"><span class="stepper__text">Deposit received<small>Estimated</small></span></li>
  <li class="stepper__item is-current"><span class="stepper__text">Pattern and toile<small>Usually 1–2 weeks (estimate)</small></span></li>
  <li class="stepper__item"><span class="stepper__text">Fitting</span></li>
  <li class="stepper__item"><span class="stepper__text">Production</span></li>
  <li class="stepper__item"><span class="stepper__text">Finishing</span></li>
  <li class="stepper__item"><span class="stepper__text">Shipped</span></li>
</ol>
```

## Dialogs

Use a native `<dialog class="dialog">` and open it with `showModal()`. Below 560px it becomes
a bottom sheet. The footer is sticky. `.dialog--wide` is for the piece configurator (pair it
with `.split` inside).

```html
<dialog class="dialog" id="measure-dlg" aria-labelledby="mtitle">
  <div class="dialog__head">
    <h2 class="dialog__title" id="mtitle">Your measurements</h2>
    <button class="btn btn--icon btn--ghost dialog__close" aria-label="Close">&times;</button>
  </div>
  <div class="dialog__body"> … fields … </div>
  <div class="dialog__foot">
    <button class="btn">Cancel</button>
    <button class="btn btn--primary">Save</button>
  </div>
</dialog>
```

## Tables and summaries

Always wrap a table in `.table-wrap`, which scrolls sideways on narrow screens. Add
`.table--stack` and a `data-label` on each `td` to turn the rows into cards below 560px.
`.num` right-aligns figures with tabular numerals.

```html
<div class="table-wrap">
  <table class="table table--stack">
    <thead><tr><th>Piece</th><th>Options</th><th class="num">Estimate</th></tr></thead>
    <tbody><tr><td data-label="Piece">Wrap dress</td><td data-label="Options">Long sleeve, plum</td><td data-label="Estimate" class="num">$480–$560</td></tr></tbody>
    <tfoot><tr><td colspan="2">Total (estimate)</td><td class="num">$480–$560</td></tr></tfoot>
  </table>
</div>

<dl class="summary">
  <dt>Subtotal (estimate)</dt><dd>$1,240–$1,520</dd>
  <dt>Deposit (30%)</dt><dd>$372–$456</dd>
  <dt class="summary__total">Total (estimate)</dt><dd class="summary__total">$1,240–$1,520</dd>
</dl>
```

## Notices and toasts

Use `.notice` for inline information and `.notice--estimate` next to checkout totals.
Toasts go in a single `.toasts` container with `role="status"`. To remove one, add
`.is-leaving` and then delete it after 200ms.

```html
<p class="notice notice--estimate">Prices are planning estimates until a maker quotes. Made-to-order pieces can't be returned for change of mind; alterations for fit are included.</p>

<div class="toasts" role="status" aria-live="polite">
  <div class="toast toast--success">Added to your bag <button class="toast__action">Undo</button></div>
</div>
```

## Footer

`layout.js` renders the footer. The disclaimer and the privacy line are required on every
page and must use this exact wording:

```html
<footer class="site-footer">
  <div class="site-footer__inner">
    <div class="site-footer__grid">
      <div><h2>Shop</h2><ul><li><a href="apparel.html">Apparel</a></li><li><a href="jewelry.html">Jewelry</a></li></ul></div>
      <div><h2>Help</h2><ul><li><a href="terms.html">Terms (draft)</a></li><li><a href="privacy.html">Privacy (draft)</a></li></ul></div>
    </div>
    <p class="disclaimer">Not professional tailoring, legal or financial advice. Prices and lead times are planning estimates until confirmed in writing.</p>
    <p class="privacy-line">Your bag, measurements and profile stay in this browser (localStorage) until you send an order.</p>
    <button class="btn btn--sm theme-toggle">Theme: system</button>
  </div>
</footer>
```

## Other helpers

- `.empty` is an empty state (for example, an empty bag).
- `.placeholder` is italic muted text for anything clearly marked as a placeholder, such
  as an unconfirmed maker.
- `.skeleton` is a loading shimmer.
- `.sticky-bar` is a bottom action bar on phones (price plus "Add to bag").
  `.sticky-bar--mobile` hides it from 900px.
- `.visually-hidden` and `.skip-link` are for accessibility.
- `prefers-reduced-motion` turns animation off. The print styles hide the chrome.

## Copy rules this system supports

- Every price carries the estimate badge or note.
- Every AI image carries `.ai-badge`.
- Never add reviews, testimonials, press logos or client counts. There is no component for
  them on purpose.
