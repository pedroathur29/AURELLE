/* Reasons restate what each product description already says. */
const REASONS: Record<string, string> = {
  hidratacao: "Traz hidratação duradoura em textura macia, para a pele ficar confortável.",
  luminosidade: "Tem textura leve, de rápida absorção, formulada para revelar luminosidade no dia a dia.",
  equilibrio: "Faz uma limpeza suave que respeita a barreira da pele, o ponto de partida da rotina.",
  "protecao-solar": "É a proteção diária com toque seco, que fecha a rotina sem pesar.",
};

/** Name, price, photo and description come from the collection cards. */
export function initRoutine() {
  const section = document.getElementById("rotina")!;
  const find = <T extends HTMLElement>(name: string) =>
    section.querySelector<T>("[data-routine-" + name + "]")!;
  const result = find("result");
  const match = find("match");
  const details = find<HTMLDetailsElement>("details");
  const image = find<HTMLImageElement>("image");
  const inputs = Array.from(section.querySelectorAll<HTMLInputElement>("input[name='need']"));
  let card: HTMLElement | null = null;
  let pointer = false;

  const select = (input: HTMLInputElement) => {
    card = document.querySelector<HTMLElement>(`[data-product][data-need="${input.value}"]`);
    if (!card) return;
    const text = (selector: string) => card!.querySelector(selector)!.textContent!.trim();
    const need = input.closest("label")!.textContent!.trim();
    const name = text(".product__name");
    // The description's own text, without the "conceptual product" line.
    const desc = card.querySelector(".product__desc")!.firstChild!.textContent!.trim();

    image.src = card.querySelector<HTMLImageElement>(".product__art img")!.src;
    find("kicker").textContent = "Recomendado para " + need.toLowerCase();
    find("name").textContent = name;
    find("reason").textContent = REASONS[input.value];
    find("price").textContent = text(".product__price");
    find("desc").textContent = desc;
    find("status").textContent = `${need}: produto recomendado, ${name}.`;
    details.open = false;
    find("empty").hidden = true;
    match.hidden = false;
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

  find("goto").addEventListener("click", () => {
    if (!card) return;
    const toggle = card.querySelector<HTMLButtonElement>("[data-product-toggle]")!;
    toggle.setAttribute("aria-expanded", "true");
    document.querySelectorAll("[data-product]").forEach((p) => p.classList.toggle("is-highlighted", p === card));
    toggle.focus({ preventScroll: true });
    card.scrollIntoView({ block: "center" });
    const shown = card;
    window.setTimeout(() => shown.classList.remove("is-highlighted"), 2200);
  });
}
