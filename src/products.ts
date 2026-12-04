export function initProducts() {
  const products = Array.from(document.querySelectorAll<HTMLElement>("[data-product]"));

  products.forEach((product) => {
    const toggle = product.querySelector<HTMLButtonElement>("[data-product-toggle]");
    toggle?.addEventListener("click", () => {
      const expanded = toggle.getAttribute("aria-expanded") === "true";
      toggle.setAttribute("aria-expanded", String(!expanded));
    });
  });
}
