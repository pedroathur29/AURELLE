# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Vite + TypeScript, vanilla Three.js for the hero 3D orb, GSAP (ScrollTrigger) for scrollytelling, plain CSS with design tokens (custom properties). User-confirmed over a React/R3F alternative, chosen for a lighter bundle, finer control over 3D/scroll performance, and clarity for learning purposes.

## Users

People in Brazil who want a quality skincare routine (cleanser, serum, moisturizer, sunscreen) and respond to a premium, editorial presentation at accessible-premium price points (plausible BR market pricing, not luxury-maison pricing).

## Product Purpose

AURELLE is a fictional premium-accessible skincare brand built as a portfolio piece. The homepage is the first deliverable: establish the brand world and let a visitor understand the brand, browse a small product preview, and land on category entry points — not a full catalog, cart, or checkout (explicitly out of scope for this stage).

## Positioning

"Cosmética botânica combinada com ciência cosmética moderna" — botanical skincare paired with modern cosmetic science. Sophisticated, confident, delicate communication; explicitly avoids the word "ritual" as a brand concept, avoids miracle-product claims, avoids fabricated clinical proof (products are fictional), and avoids generic e-commerce/template aesthetics.

## Operating Context

Single homepage (no catalog/cart/checkout yet). Visitor arrives from organic/portfolio discovery, scrolls through a short brand narrative (scrollytelling: nature → science → balance), previews four fictional products, and reaches "discover your routine" category entry points for a future store. Newsletter signup on this page is demonstrative only (client-side validation + confirmation state, no real backend).

## Capabilities and Constraints

- Four fictional products with BRL pricing: Gel de Limpeza Facial (R$69), Sérum Facial (R$119), Hidratante Facial (R$89), Protetor Solar (R$99).
- No real backend: newsletter and search/cart (if added) are demonstrative/local only — must not simulate a real submission to a nonexistent backend.
- No real clinical claims, certifications, or test results may be invented for the fictional products.
- Must not use real-brand product photography; product imagery is temporary local mockups (packaging) clearly understood as provisional, to be swapped later.
- Hero 3D object (pearlescent entwined-ribbon orb) is the brand's signature symbol — must read as a sculptural object, not a generic torus or plain pink sphere.
- Performance budget: single 3D scene, capped pixel ratio, pause when off-screen, progressive load, must respect `prefers-reduced-motion` with a static/minimal-transition fallback.
- Catalog, cart, and checkout are explicitly out of scope for this stage.

## Brand Commitments

- Name: AURELLE. Wordmark set in Playfair Display, all caps, generous tracking.
- Tagline: "Sua pele, em equilíbrio." Conceptual signature: "A ciência do equilíbrio."
- Scrollytelling narrative line: "A natureza inspira." / "A ciência transforma." / "O equilíbrio revela."
- Typography system (binding, user-specified): Playfair Display for wordmark/editorial headings/display lines; Montserrat for body/nav/buttons/labels/UI. Loaded via `@fontsource/playfair-display` and `@fontsource/montserrat` if compatible with the stack, with serif/sans-serif fallbacks.
- Palette (binding, user-specified): Ivory `#F5F0E8`, Sand `#DCCBB8`, Blush `#D9B7B5`, Taupe `#A58B75`, Espresso `#39332F` — ivory/cream dominant, blush as accent/detail, espresso for text/contrast/nav. Not all colors at equal intensity.
- Visual references on hand at `design-references/` (treated as direction, not literal layouts or final assets — see Evidence on Hand).

## Evidence on Hand

- `design-references/01-orb-reference-user.webp` — user's chosen reference for the hero symbol's form: two glass-like entwined ribbons forming a sphere with a visible central opening. Highest-priority reference for the 3D object's geometry.
- `design-references/03-orb-visual-reference.png` — material/lighting reference for the orb: translucent, pearlescent, blush/champagne/peach/ivory reflections, soft studio lighting.
- `design-references/02-brand-board-concept.png` — brand identity concept board (wordmark, packaging, palette, typography). Treated as concept direction, not final spec.
- `design-references/04-homepage-moodboard-wide.png` and `06-homepage-layout-reference.png` — homepage composition/atmosphere and section structure references.
- `design-references/05-design-system-moodboard.png` — confirms exact typography/palette/responsive direction.
- No real product photography, clinical data, testimonials, or press exist and none may be fabricated. Product packaging imagery must be built as clearly-provisional local mockups.

## Product Principles

1. Editorial, not e-commerce: generous negative space, asymmetric composition, no generic banner-hero/centered-CTA pattern, no stock-template feel.
2. The 3D orb is the brand's signature and anchors the hero and scrollytelling — it must look like a designed object, not decoration.
3. Light, controlled palette: ivory/cream dominant, blush reserved for accents and highlights, espresso reserved for text/contrast/nav — never applied at equal intensity.
4. Narrative restraint: scrollytelling is short and intentional, never a long scroll-jacked sequence; scrolling always stays natural.
5. Truthful fiction: premium tone without fabricated proof; placeholders are explicitly identified as provisional, never presented as final assets.

## Accessibility & Inclusion

Semantic HTML, visible keyboard focus, adequate contrast against the light palette, alt text on imagery, labeled form controls, and a fully functional `prefers-reduced-motion` fallback where the brand narrative is understandable without relying on animation or the 3D scene.
