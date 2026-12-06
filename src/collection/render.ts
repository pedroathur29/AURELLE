import { PRODUCTS, STEPS, type Product } from "../data/collection";
import { layoutFor } from "./layout";

/*
 * Builds the collection's markup from the data at build time (see
 * vite.config.ts), so the page works and is indexable without JavaScript;
 * collection.ts then adds filtering and motion on top.
 */

const escape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const formatPrice = (value: number) =>
  "R$ " + value.toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");

const pad = (n: number) => String(n).padStart(2, "0");

function card(product: Product, index: number, slot: ReturnType<typeof layoutFor>[number]) {
  const step = STEPS.find((s) => s.id === product.step)!;
  const stepNo = STEPS.indexOf(step) + 1;
  const id = escape(product.slug);
  const { src, width, height, alt } = product.image;
  const classes = ["product", "product--" + slot.variant, slot.flip ? "is-flipped" : ""].filter(Boolean).join(" ");
  return `
          <li id="produto-${id}" class="${classes}" data-product data-step="${product.step}"${
            product.need ? ` data-need="${product.need}"` : ""
          }>
            <div class="product__stage">
              <span class="product__index" aria-hidden="true">${pad(index + 1)}</span>
              <span class="product__plinth" aria-hidden="true"></span>
              <img class="product__cutout" src="${escape(src)}" width="${width}" height="${height}" alt="${escape(alt)}" loading="lazy" decoding="async" />
            </div>
            <div class="product__body">
              <p class="product__step"><span>${step.number}</span>${escape(step.label)}</p>
              <h3 class="product__name">${escape(product.name)}</h3>
              <p class="product__lead">${escape(product.description)}</p>
              <p class="product__price-line">
                <span class="product__price">${formatPrice(product.price)}</span>
                <span class="product__price-note">preço ilustrativo</span>
              </p>
              <button class="product__toggle" type="button" data-product-toggle aria-expanded="false" aria-controls="desc-${id}">
                <span>Detalhes do produto</span>
                <i aria-hidden="true"></i>
              </button>
              <div id="desc-${id}" class="product__desc">
                <div class="product__desc-inner">
                  <p class="product__desc-lead">${escape(product.description)}</p>
                  <dl class="product__facts">
                    <div><dt>Na rotina</dt><dd>Passo ${stepNo} de ${STEPS.length}: ${escape(step.label.toLowerCase())}</dd></div>
                    <div><dt>Destaques</dt><dd>${product.highlights.map(escape).join(" · ")}</dd></div>
                    <div><dt>Embalagem</dt><dd>${escape(product.packaging)}</dd></div>
                  </dl>
                  <p class="product__status">Produto conceitual, sem venda.</p>
                </div>
              </div>
            </div>
          </li>`;
}

const plural = (n: number) => (n === 1 ? "1 produto" : `${n} produtos`);

export function renderCollection(products: Product[] = PRODUCTS) {
  const slots = layoutFor(products.length);
  // Only steps that have products get a filter.
  const steps = STEPS.filter((s) => products.some((p) => p.step === s.id));
  // Each filter reads as an entry in an index: its number (the brand's two
  // rings for "all"), its name, and how many packages it holds.
  const rings = `<svg viewBox="0 0 48 48"><circle cx="20" cy="22" r="12" /><circle cx="28" cy="26" r="12" /></svg>`;
  const filter = (id: string, mark: string, label: string, n: number, on: boolean) =>
    `<button type="button" class="collection__filter" data-filter="${id}" aria-pressed="${on}">` +
    `<span class="collection__filter-mark" aria-hidden="true">${mark}</span>` +
    `<span class="collection__filter-text"><span class="collection__filter-label">${escape(label)}</span>` +
    `<small class="collection__filter-count">${plural(n)}</small></span></button>`;
  const filters = [
    filter("", rings, "Todos", products.length, true),
    ...steps.map((s) => filter(s.id, s.number, s.label, products.filter((p) => p.step === s.id).length, false)),
  ].join("\n            ");

  return `
        <div class="collection__bar">
          <div class="collection__filters" role="group" aria-label="Filtrar a coleção por passo da rotina">
            ${filters}
          </div>
          <p class="collection__count" data-collection-count aria-live="polite">${plural(products.length)}</p>
        </div>
        <ol class="collection__grid" data-collection-grid>${products.map((p, i) => card(p, i, slots[i])).join("")}
        </ol>`;
}
