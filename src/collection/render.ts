import { PRODUCTS, STEPS, type Product } from "../data/collection";

/*
 * Builds the catalogue's markup from the data at build time (see
 * vite.config.ts), so the page works and is indexable without JavaScript;
 * collection.ts then adds filtering and the product sheet on top.
 */

const escape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const formatPrice = (value: number) =>
  "R$ " + value.toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");

function card(product: Product) {
  const step = STEPS.find((s) => s.id === product.step)!;
  const stepNo = STEPS.indexOf(step) + 1;
  const id = escape(product.slug);
  const { src, width, height, alt } = product.image;
  // A low, wide package stands less tall than a bottle or a tube.
  const low = width / height > 0.7;
  return `
          <li id="produto-${id}" class="product${low ? " product--low" : ""}" data-product data-step="${product.step}"${
            product.need ? ` data-need="${product.need}"` : ""
          }>
            <div class="product__stage">
              <img class="product__cutout" src="${escape(src)}" width="${width}" height="${height}" alt="${escape(alt)}" loading="lazy" decoding="async" />${
                product.photo
                  ? `
              <img class="product__photo" src="${escape(product.photo.src)}" width="${product.photo.width}" height="${product.photo.height}" style="object-position: ${product.photo.focus}" alt="" loading="lazy" decoding="async" />`
                  : ""
              }
              <span class="product__more" aria-hidden="true"></span>
            </div>
            <p class="product__step">${step.number} · ${escape(step.label)}</p>
            <h3 class="product__name">
              <button class="product__open" type="button" data-product-open aria-haspopup="dialog">${escape(product.name)}</button>
            </h3>
            <p class="product__price">${formatPrice(product.price)}</p>
            <div class="product__desc">
              <p class="product__lead">${escape(product.description)}</p>
              <dl class="product__facts">
                <div><dt>Na rotina</dt><dd>Passo ${stepNo} de ${STEPS.length}: ${escape(step.label.toLowerCase())}</dd></div>
                <div><dt>Destaques</dt><dd>${product.highlights.map(escape).join(" · ")}</dd></div>
                <div><dt>Embalagem</dt><dd>${escape(product.packaging)}</dd></div>
              </dl>
            </div>
          </li>`;
}

const plural = (n: number) => (n === 1 ? "1 produto" : `${n} produtos`);

const sheet = `
        <dialog class="sheet" data-sheet aria-labelledby="ficha-nome">
          <button type="button" class="sheet__close" data-sheet-close aria-label="Fechar">×</button>
          <div class="sheet__inner">
            <div class="sheet__visual"><img data-sheet-photo alt="" /></div>
            <div class="sheet__body" data-sheet-body>
              <p class="product__step" data-sheet-step></p>
              <h3 id="ficha-nome" class="sheet__name" data-sheet-name></h3>
              <p class="sheet__price"><span data-sheet-price></span> <small>preço ilustrativo</small></p>
              <div data-sheet-details></div>
              <p class="sheet__status">Produto conceitual, sem venda.</p>
              <div class="sheet__walk" data-sheet-walk>
                <button type="button" data-sheet-prev aria-label="Produto anterior">←</button>
                <span data-sheet-position aria-live="polite"></span>
                <button type="button" data-sheet-next aria-label="Próximo produto">→</button>
              </div>
            </div>
          </div>
        </dialog>`;

export function renderCollection(products: Product[] = PRODUCTS) {
  // Only steps that have products get a filter.
  const steps = STEPS.filter((s) => products.some((p) => p.step === s.id));
  const filter = (id: string, label: string, n: number, on: boolean) =>
    `<button type="button" class="collection__filter" data-filter="${id}" aria-pressed="${on}">` +
    `${escape(label)} <small>${n}</small></button>`;
  const filters = [
    filter("", "Todos", products.length, true),
    ...steps.map((s) => filter(s.id, s.label, products.filter((p) => p.step === s.id).length, false)),
  ].join("\n            ");

  return `
        <div class="collection__bar">
          <div class="collection__filters" role="group" aria-label="Filtrar a coleção por passo da rotina">
            ${filters}
          </div>
          <p class="collection__count" data-collection-count aria-live="polite">${plural(products.length)}</p>
        </div>
        <ol class="collection__grid" data-collection-grid>${products.map(card).join("")}
        </ol>${sheet}`;
}
