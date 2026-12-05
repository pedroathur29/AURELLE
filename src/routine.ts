/* Reasons restate what each product description already says. */
const REASONS: Record<string, string> = {
  hidratacao: "Hidratação duradoura em textura macia, para a pele ficar confortável.",
  luminosidade: "Textura leve e de rápida absorção, formulada para revelar luminosidade no dia a dia.",
  equilibrio:
    "O equilíbrio começa na limpeza: suave, respeita a barreira da pele e prepara os próximos passos.",
  "protecao-solar": "Proteção diária com toque seco, que fecha a rotina sem pesar na pele.",
};

/** Name and price come from the collection cards, which stay the one source. */
export function initRoutine() {
  const section = document.getElementById("rotina")!;
  const find = <T extends HTMLElement>(name: string) =>
    section.querySelector<T>("[data-routine-" + name + "]")!;
  const result = find("result");
  const match = find("match");
  const link = find<HTMLAnchorElement>("link");
  const photo = find<HTMLImageElement>("image");
  const inputs = Array.from(section.querySelectorAll<HTMLInputElement>("input[name='need']"));
  let card: HTMLElement | null = null;
  let pointer = false;
  let timer = 0;

  const select = (input: HTMLInputElement) => {
    card = document.querySelector<HTMLElement>(`[data-product][data-need="${input.value}"]`);
    if (!card) return;
    const text = (selector: string) => card!.querySelector(selector)!.textContent!.trim();
    const need = input.closest("label")!.querySelector(".need__word")!.textContent!.trim();
    const name = text(".product__name");

    // Drives the section's tint and which drawing is shown.
    section.dataset.view = input.value;
    find("name").textContent = name;
    find("need").textContent = need.toLowerCase();
    // The collection's photograph, so the recommendation shows the package.
    const source = card.querySelector<HTMLImageElement>(".product__cutout")!;
    photo.src = source.currentSrc || source.src;
    photo.alt = source.alt;
    photo.hidden = false;
    find("reason").textContent = REASONS[input.value];
    find("price").textContent = text(".product__price");
    find("link-label").textContent = `Ver ${name} na coleção`;
    link.href = "#" + card.id;
    find("status").textContent = `${need}: produto recomendado, ${name}.`;
    find("empty").hidden = true;
    match.hidden = false;
    // Restart the entrance for each new choice.
    [match, photo].forEach((el) => el.classList.remove("is-entering"));
    void match.offsetWidth;
    [match, photo].forEach((el) => el.classList.add("is-entering"));
  };

  inputs.forEach((input) => {
    input.addEventListener("change", () => {
      select(input);
      // After a tap the result may be below the fold; keyboard focus stays put.
      if (pointer) result.scrollIntoView({ block: "nearest" });
      pointer = false;
    });
  });
  section.addEventListener("pointerdown", () => (pointer = true));
  section.addEventListener("keydown", () => (pointer = false));
  // The browser may restore a checked option when the page is reloaded.
  const restored = inputs.find((i) => i.checked);
  if (restored) select(restored);

  link.addEventListener("click", (event) => {
    if (!card) return;
    event.preventDefault();
    const shown = card;
    // A filter may be hiding the card: show the whole collection first.
    if (shown.hidden) document.querySelector<HTMLButtonElement>('[data-filter=""]')?.click();
    const toggle = shown.querySelector<HTMLButtonElement>("[data-product-toggle]")!;
    toggle.setAttribute("aria-expanded", "true");
    document
      .querySelectorAll("[data-product]")
      .forEach((p) => p.classList.toggle("is-highlighted", p === shown));
    toggle.focus({ preventScroll: true });
    shown.scrollIntoView({ block: "center" });
    window.clearTimeout(timer);
    timer = window.setTimeout(() => shown.classList.remove("is-highlighted"), 2600);
  });
}
