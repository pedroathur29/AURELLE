/* Reasons restate what each product description already says. */
const REASONS: Record<string, string> = {
  hidratacao: "Hidratação duradoura em textura macia, para a pele ficar confortável.",
  luminosidade: "Textura leve e de rápida absorção, formulada para revelar luminosidade no dia a dia.",
  equilibrio:
    "O equilíbrio começa na limpeza: suave, respeita a barreira da pele e prepara os próximos passos.",
  "protecao-solar": "Proteção diária com toque seco, que fecha a rotina sem pesar na pele.",
};

/**
 * Name, price and photograph come from the collection cards, which stay the
 * one source. All four recommendations are built up front and stacked, so the
 * area keeps the height of the tallest at any width and choosing one moves
 * nothing. Choosing never scrolls the page.
 */
export function initRoutine() {
  const section = document.getElementById("rotina")!;
  const find = <T extends Element = HTMLElement>(name: string, from: ParentNode = section) =>
    from.querySelector<T>("[data-routine-" + name + "]")!;
  const inputs = Array.from(section.querySelectorAll<HTMLInputElement>("input[name='need']"));
  const template = find<HTMLTemplateElement>("template");
  const result = find("result");
  const photos = find("photos");
  let timer = 0;

  const show = (card: HTMLElement) => {
    // A filter may be hiding the card: show the whole collection first.
    if (card.hidden) document.querySelector<HTMLButtonElement>('[data-filter=""]')?.click();
    const toggle = card.querySelector<HTMLButtonElement>("[data-product-toggle]")!;
    toggle.setAttribute("aria-expanded", "true");
    document
      .querySelectorAll("[data-product]")
      .forEach((p) => p.classList.toggle("is-highlighted", p === card));
    toggle.focus({ preventScroll: true });
    card.scrollIntoView({ block: "center" });
    window.clearTimeout(timer);
    timer = window.setTimeout(() => card.classList.remove("is-highlighted"), 2600);
  };

  const options = inputs.flatMap((input) => {
    const card = document.querySelector<HTMLElement>(`[data-product][data-need="${input.value}"]`);
    if (!card) return [];
    const text = (selector: string) => card.querySelector(selector)!.textContent!.trim();
    const need = input.closest("label")!.querySelector(".need__word")!.textContent!.trim();
    const name = text(".product__name");

    const panel = template.content.firstElementChild!.cloneNode(true) as HTMLElement;
    find("need", panel).textContent = need.toLowerCase();
    find("name", panel).textContent = name;
    find("reason", panel).textContent = REASONS[input.value];
    find("price", panel).textContent = text(".product__price");
    find("link-label", panel).textContent = `Ver ${name} na coleção`;
    const link = find<HTMLAnchorElement>("link", panel);
    link.href = "#" + card.id;
    link.addEventListener("click", (event) => {
      event.preventDefault();
      show(card);
    });
    result.append(panel);

    const source = card.querySelector<HTMLImageElement>(".product__cutout")!;
    const photo = document.createElement("img");
    photo.className = "routine__photo";
    photo.dataset.need = input.value;
    photo.loading = "lazy";
    photo.decoding = "async";
    photo.alt = source.alt;
    photo.src = source.getAttribute("src")!;
    photos.append(photo);

    return [{ input, need, name, panel, photo }];
  });

  const select = (input: HTMLInputElement) => {
    const chosen = options.find((o) => o.input === input);
    if (!chosen) return;
    // Drives the section's tint and which drawing is shown.
    section.dataset.view = input.value;
    options.forEach((o) => {
      o.panel.classList.toggle("is-active", o === chosen);
      o.photo.classList.toggle("is-active", o === chosen);
    });
    find("empty").classList.add("is-gone");
    find("status").textContent = `${chosen.need}: produto recomendado, ${chosen.name}.`;
  };

  inputs.forEach((input) => input.addEventListener("change", () => select(input)));
  // The browser may restore a checked option when the page is reloaded.
  const restored = inputs.find((i) => i.checked);
  if (restored) select(restored);
}
