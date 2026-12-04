export function initProducts() {
  const products = Array.from(document.querySelectorAll<HTMLElement>("[data-product]"));

  products.forEach((product) => {
    const toggle = product.querySelector<HTMLButtonElement>("[data-product-toggle]");
    toggle?.addEventListener("click", () => {
      const expanded = toggle.getAttribute("aria-expanded") === "true";
      toggle.setAttribute("aria-expanded", String(!expanded));
    });
  });

  document.querySelectorAll<HTMLButtonElement>("[data-need-link]").forEach((button) => {
    button.addEventListener("click", () => {
      const need = button.dataset.needLink;
      const match = products.find((p) => p.dataset.need === need);
      if (!match) return;

      match.scrollIntoView({ behavior: "smooth", block: "center" });
      products.forEach((p) => p.classList.toggle("is-highlighted", p === match));
      window.setTimeout(() => match.classList.remove("is-highlighted"), 2200);
    });
  });
}
