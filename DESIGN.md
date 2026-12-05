---
name: AURELLE
description: Cosmética botânica combinada com ciência cosmética moderna — an editorial, ivory-and-blush skincare homepage anchored by a sculptural pearl-glass ribbon symbol.
colors:
  ivory: "#F5F0E8"
  sand: "#DCCBB8"
  blush: "#D9B7B5"
  taupe: "#A58B75"
  espresso: "#39332F"
typography:
  display:
    fontFamily: "Playfair Display, Iowan Old Style, Georgia, serif"
    fontSize: "clamp(2.6rem, 7vw, 5.6rem)"
    fontWeight: 600
    lineHeight: 0.95
    letterSpacing: "0.08em"
  headline:
    fontFamily: "Playfair Display, Iowan Old Style, Georgia, serif"
    fontSize: "clamp(2.2rem, 5vw, 3.6rem)"
    fontWeight: 600
    lineHeight: 1.08
    letterSpacing: "-0.01em"
  tagline:
    fontFamily: "Playfair Display, Iowan Old Style, Georgia, serif"
    fontSize: "clamp(1.35rem, 2.4vw, 1.9rem)"
    fontWeight: 500
    letterSpacing: "0em"
  body:
    fontFamily: "Montserrat, Helvetica Neue, Arial, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "Montserrat, Helvetica Neue, Arial, sans-serif"
    fontSize: "0.82rem"
    fontWeight: 400
    letterSpacing: "0.06em"
rounded:
  none: "0px"
  hairline: "2px"
  pill: "999px"
spacing:
  edge: "clamp(1.5rem, 4vw, 4.5rem)"
  section: "clamp(5rem, 10vw, 9rem)"
  measure: "62ch"
components:
  button-cta:
    backgroundColor: "transparent"
    textColor: "{colors.espresso}"
    typography: "{typography.label}"
    padding: "0 0 0.35rem 0"
  button-cta-hover:
    textColor: "{colors.taupe}"
  nav-link:
    textColor: "{colors.espresso}"
    typography: "{typography.label}"
  product-card:
    backgroundColor: "{colors.ivory}"
    rounded: "{rounded.hairline}"
    padding: "1.75rem 1.5rem 1.5rem"
---

# Design System: AURELLE

## Overview

**Creative North Star: "The Ivory Atelier"**

AURELLE reads as a quiet, confident atelier rather than a storefront: generous ivory ground, one sculptural object doing the brand's talking, and typography that alternates between an editorial serif voice and a restrained sans-serif working voice. The system is built around restraint — color, motion, and ornament are all spent sparingly so that when blush or Playfair Display italics do appear, they register as deliberate accents rather than default decoration. Nothing in the shipped build uses a stock e-commerce pattern (no centered hero banner, no icon-plus-heading card grid, no drop-shadowed panels); composition is asymmetric, and depth is conveyed through tonal layering and hairline rules rather than shadows.

The palette stays overwhelmingly ivory/cream, with blush reserved for the orb's glass, selection highlight, and small decorative rings, and espresso reserved for text, the footer, and contrast moments — confirming the binding PRODUCT.md palette commitment as actually built, including its "never equal intensity" constraint. Motion is physical, not decorative: the hero orb drifts and rotates continuously using `cubic-bezier(0.16, 1, 0.3, 1)` easing, scroll-driven beats fade up on the same curve, and the whole system collapses to a static, reduced-motion-safe state rather than degrading awkwardly.

**Key Characteristics:**
- Ivory-dominant, blush-as-accent, espresso-as-contrast — never applied at equal weight.
- A single signature 3D object (the glass ribbon orb) carries the brand identity; no stock iconography stands in for it.
- Flat-by-default surfaces; depth comes from `color-mix` tonal shifts and hairline dividers, not box-shadow.
- Near-zero corner radius throughout, with circles/pills reserved for ornamental rings and the scrollbar thumb.
- Bilingual-ready editorial typography pairing: Playfair Display (serif, display/voice) against Montserrat (sans, working UI text).

## Colors

The palette is narrow and warm: five named tokens, two of them (ivory, espresso) carrying almost all of the visual weight, with blush, sand, and taupe used only for accents and secondary ink.

### Primary
- **Espresso** (`#39332F`): Primary text color, the footer's inverted surface background, nav/focus-ring color, and the orb's dark warm rim light. Carries contrast and authority.

### Secondary
- **Blush** (`#D9B7B5`): The orb's and selection highlight's accent color; the scrollbar thumb; decorative ring strokes; the newsletter confirmation message color. Never used as a large background — always a small or translucent surface.
- **Taupe** (`#A58B75`): Secondary ink (darkened via `color-mix(in srgb, taupe 55%, espresso)` into `--taupe-ink` for AA-contrast labels), decorative ring strokes, bottle cap/pump illustration fills, scrollbar hover.

### Neutral
- **Ivory** (`#F5F0E8`): The dominant surface (`--surface`), card background, and footer text-on-dark color.
- **Sand** (`#DCCBB8`): Blended into `--surface-raised` (`color-mix(in srgb, ivory 70%, sand)`) for the Collection section's slightly-deeper ground, and into dividers (`essence__narrative span`).

### Named Rules
**The Never-Equal-Intensity Rule.** Ivory, blush, and espresso never appear at matched visual weight in the same composition — one is always dominant (ivory ground), one is accent (blush, used sparingly), one is contrast (espresso, used for text and the footer reversal). This is enforced throughout the build, not just stated as intent.

**The Ink-Is-Never-Black Rule.** All running text resolves to `--ink` (espresso) or a `color-mix` blend of it (`--ink-soft`, `--taupe-ink`) — pure black never appears as a text or UI color.

## Typography

**Display Font:** Playfair Display (with Iowan Old Style, Georgia, serif fallback)
**Body Font:** Montserrat (with Helvetica Neue, Arial, sans-serif fallback)

**Character:** A wide, tracked serif wordmark and italic editorial voice set against a tight, uppercase, small-size sans for every functional and navigational element — the pairing reads as "gallery placard next to lab label."

### Hierarchy
- **Display** (600, `clamp(2.6rem, 7vw, 5.6rem)`, line-height 0.95, letter-spacing 0.08em): The AURELLE wordmark in the hero `h1` only.
- **Headline** (600, `clamp(2.2rem, 5vw, 3.6rem)` down to `clamp(2rem, 4vw, 3rem)`, line-height 1.08, letter-spacing -0.01em): Section `h2`s (Essência, Coleção, Rotina).
- **Tagline/voice** (500 italic, `clamp(1.35rem, 2.4vw, 1.9rem)` for the hero tagline; `clamp(1.9rem, 3.8vw, 3.5rem)` for scrollytelling beats): The brand's spoken line ("Sua pele, em equilíbrio.") and the three scroll-revealed narrative beats — always italic Playfair, never upright.
- **Body** (400, 16px, line-height 1.6, max-width `62ch`/`--measure`): Paragraph copy throughout.
- **Label** (400, 0.72–0.85rem, letter-spacing 0.05–0.16em, uppercase): Nav links, CTA links, product "Ver detalhes" links, the scroll cue, and the footer's muted institutional links.

### Named Rules
**The Italic-Voice Rule.** Whenever Playfair Display carries a spoken brand line (tagline, scrollytelling beats, footer signature) rather than a label, it is italic. Upright Playfair is reserved for the wordmark and section headlines.

## Layout

The page is a single fixed-width content column constrained by two fluid tokens: `--edge` (`clamp(1.5rem, 4vw, 4.5rem)`, the horizontal page margin used by every full-bleed section) and `--section-space` (`clamp(5rem, 10vw, 9rem)`, the vertical rhythm between major sections). Body copy additionally caps at `--measure` (62ch) wherever it runs long (Essência paragraph).

Section-level grids are bespoke per section rather than a shared 12-column system: the hero is a flex column with the content column capped at `min(100%, 46%)` beside the fixed 3D stage; Essência is a 2-column grid (`1fr 1.1fr`) that collapses to one column under 820px; the Collection grid is four equal columns (identical 7:10 photo areas, two-line name slot so prices align), stepping to two under 1000px and one centred column under 560px; the Routine is two columns (words, drawing and recommendation), one column under 820px. Breakpoints observed: 1000px, 900px, 860px, 820px, 720px, 560px, 540px — each tuned to its own section rather than drawn from one global set.

The hero action, "Começar a jornada", pairs an espresso seal (the brand's paired rings around a downward arrow, since it leads down into the story) with a two-line label; on hover or focus the label underlines and the arrow nudges down.

The 3D symbol stage is `position: fixed; inset: 0` behind the content. The story is a 270vh section with a sticky panel (native scroll, nothing pinned or snapped) whose three acts are a pure function of scroll position: the symbol with botanical line drawings and morning light, words on the left; a wide-angle close-up that crosses to the left over laboratory graticules, words and annotations on the right; then a long-lens pull-back with the symbol at rest inside two converging rings, while a champagne ground in the Collection colour rises with the tagline. In the story the products lead and the symbol steps aside: after the hero it shrinks to a small, nearly still accent near the top right (top centre for the finale) and only turns gently between acts. The four packages are 3D models built in Blender from the approved photographs (tools/blender/build_products.py; labels in tools/blender/labels, drawn in Playfair Display and Montserrat as on the real packs): thick frosted-glass shells with heavy bases, a pump with crimp groove, tapered curved spout and visible dip tube, a Boston-round serum with stepped collar, clear glass bulb and pipette rod, a jar with seam under a horizontally brushed lid, and a tube with a rolled shoulder, ribbed crimp and a flip cap with seam and recess; paper labels drawn to the surfaces' true proportions, matte plastic with varied roughness, satin champagne metal, ambient occlusion baked into vertex colours. They are lit by their own packshot studio in warm daylight tones (src/orb/studio.ts: softbox, rim strip and overhead panel reflections) with the Khronos PBR Neutral curve on the product pass only, so highlights never clip and the champagne stays pale. Frosted glass is approximated without a transmission pass (products.ts, glassShading): edge-on walls grow denser and more reflective, which reads as glass thickness, and the facing wall glows softly as light scattered through the frosting. Close-up review renders (tools/blender/render_closeups.py) use real frosted glass, warm light, the same tone curve and the framing of each reference photograph; tools/blender/compare.py sets them beside the photographs. They ship as one Draco-compressed GLB (src/assets/products/aurelle-products.glb, about 130 KB, decoder in public/draco) loaded by src/orb/products.ts; if it fails to load the story falls back to the cut-out photographs. They are drawn in a second pass in front of the symbol with their own studio light. They stand on a turntable tied to the scroll (src/storyTimeline.ts): one product in focus per gesture (Limpar, Tratar, Hidratar, Proteger), handed over in short eased turns with holds between, each turning slowly while in focus, and the finale opens the turntable into a row. Beside the product in focus, a notes column (step, name, three short attributes, a hairline reaching back to the product) cross-fades with it; on phones the notes sit centred under the product. Act texts keep to the left column on landscape screens. Reduced motion and no-WebGL show the still story with the cut-out photographs; the collection keeps the full photographs. All story motion eases toward the scroll with the symbol's damping; DOM text moves with transforms and opacity only. Headlines arrive word by word; drawings trace with scroll. Section order: hero, story, Collection, Essência, routine. Motion: staggered hero entrance, one-time fade-up reveals, soft photo zoom on hover and ring drift. Each act carries one short supporting line. The routine is an editorial two-column section: a native radio group set as large italic words marked by a pearl, and a line drawing, section tint and short recommendation that change with the choice; it links to the product card and repeats no photo. Under `prefers-reduced-motion`, or without WebGL, the story stacks as a plain section (`.is-static`). Upright screens up to 900px give the symbol the top of the hero and the text the rest.

## Elevation & Depth

The system is flat by default: no decorative box-shadow anywhere in the build. Depth is conveyed through tonal layering (`color-mix` blends shifting a surface a few percent toward an adjacent token: `--surface-raised`, `--ink-soft`, `--taupe-ink`) and hairline 1px rules (section dividers, footer borders, the routine band's 1px gaps). The one functional "shadow" in the stylesheet is a 1px solid outline standing in for a highlight ring, not a drop shadow.

### Shadow Vocabulary
- **Scroll header hairline** (`box-shadow: 0 1px 0 rgba(57,51,47,0.08)`): Appears only once the header has scrolled past the hero, signaling that it now floats over content.
- **Highlighted product ring** (`box-shadow: 0 0 0 1px var(--espresso)`): A functional selection indicator on the product matching the visitor's chosen "routine need," not an ambient shadow.

### Named Rules
**The Flat-By-Default Rule.** Surfaces are flat at rest; the only two box-shadow uses in the entire build are state-driven (scrolled header, selected product) — never an ambient resting shadow on a card or button.

## Shapes

Corner radius is near-zero everywhere functional: product cards use 2px (`--hairline`, barely perceptible, enough to soften a sharp rectangle without reading as "rounded-UI"), the skip link and focus ring use 2px, and buttons/links carry no radius since they are text-plus-underline, not boxes. True roundness is reserved for ornament: the scrollbar thumb is a full pill (999px), the footer's social placeholders are circles (50%), and the decorative ring SVGs (essence, routine) are concentric open circles echoing the orb's ribboned-circle form.

## Components

### Buttons / CTA Links
- **Shape:** No container — a text label with a 1px bottom border (`border-bottom: 1px solid var(--ink)`), not a filled/radius button.
- **Primary (`.cta`):** Espresso text and border at rest; on hover/focus the icon's gap widens (`gap: 0.6rem → 1rem`) and the text shifts to `--taupe-ink`, both over `var(--dur-m)` (0.6s) on the shared expo-out ease.
- **Secondary:** None distinct — every CTA in the build (hero, newsletter arrow, product toggle) follows this underline-plus-arrow pattern or its label-only variant (nav links, which underline left-to-right on hover via a `::after` reveal).

### Cards (Product)
- **Corner Style:** 2px radius.
- **Background:** Ivory, flat.
- **Shadow Strategy:** None at rest; a 1px espresso outline only when the card is algorithmically highlighted as matching the visitor's chosen routine need (see Elevation).
- **Border:** None at rest.
- **Internal Padding:** a full-bleed 7:10 product photograph, then `1.5rem` side padding around name, price, and an accordion-style "Ver detalhes" toggle that expands a description via animated `max-height`.

### Inputs / Fields (Newsletter)
- **Style:** No border box — a transparent input sitting on a single 1px bottom rule (`border-bottom`), matching the CTA link's underline language rather than a conventional bordered field.
- **Focus:** Inherits the global `:focus-visible` treatment (2px espresso outline, 3px offset, 2px radius).
- **Error / Disabled:** A status message region (`role="status"`) switches to a lighter rose (`#E4A2A0`) on `data-state="error"`; otherwise confirmation copy renders in blush.

### Navigation
- **Style:** Fixed header, transparent over the hero; once scrolled (`.is-scrolled`), the inner bar gains a translucent ivory background (`rgba(ivory, 0.86)`) with `backdrop-filter: blur(10px)` and the hairline shadow described above.
- **Typography:** Uppercase Label scale (0.82rem, 0.06em tracking).
- **States:** Links underline left-to-right from a 0-width `::after` on hover/focus — no color change, no background hover.
- **Mobile treatment:** Below 720px, the inline nav is replaced by a hamburger toggle; the mobile panel is a full-width translucent ivory overlay in large italic-free Playfair Display (1.4rem) stacked vertically, closing on link click or Escape.

### Signature Component: The Pearl-Glass Symbol
The AURELLE symbol, modelled on `img/Simbolo.jpg`: one closed ribbon with a single full twist, a thin cupped centre and two thicker rounded lips (custom geometry in `symbolGeometry.ts`). The material (`pearlGlass.ts`) is a single-pass shader: champagne-to-ivory wrap light, procedural studio reflections, a faint blush pearl shift and real alpha over the page, with a soft contact shadow. Low-capability devices get fewer segments and a lower pixel ratio; without WebGL the reference photo replaces the model. It is the one recurring 3D presence.

## Do's and Don'ts

### Do:
- **Do** keep blush, sand, and taupe as accents against an ivory ground — ivory and espresso carry the composition's actual weight.
- **Do** use the expo-out ease (`cubic-bezier(0.16, 1, 0.3, 1)`) and the two shared durations (`--dur-m` 0.6s, `--dur-l` 1.1s) for any new transition; don't introduce a third easing curve.
- **Do** build new CTAs as underline-plus-arrow text, matching `.cta`, rather than a filled rounded button — no filled button exists anywhere in the shipped build.
- **Do** respect `prefers-reduced-motion` fully: every animated property in the system (orb motion, scroll beats, header blur-in, hover transitions) already has a defined static fallback; new motion must add one too.
- **Do** keep the orb as the system's only 3D/illustrative symbol; products are 3D models in the story (regenerate with `blender -b --factory-startup --python tools/blender/build_products.py`) and photographs in the collection (`src/assets/products`, shared baseline and framing).

### Don't:
- **Don't** add drop shadows to cards or buttons at rest — the system conveys depth via tonal `color-mix` layering and hairline rules, and the only two shadows in the build are both state-driven.
- **Don't** raise corner radius above the established hairline (2px) for rectangular surfaces; reserve full circles/pills for ornamental rings and the scrollbar.
- **Don't** introduce a label-above-heading (kicker/eyebrow) pattern. The build's one small-caps line under the hero tagline ("A ciência do equilíbrio.") is a confirmed, repeated brand signature line (it also appears, differently styled, in the footer) — not a section-labeling device, and it should not be generalized into a reusable "eyebrow" component for new sections.
- **Don't** use the word "ritual" as brand language, invent clinical claims, or use real product photography — these are PRODUCT.md commitments the visual system must not contradict.
