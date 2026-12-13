const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/*
 * The catalogue: filtering by routine step and the sheet that opens for one
 * product. The markup comes from the data at build time (collection/render.ts).
 */
export function initCollection() {
  const section = document.getElementById("colecao");
  const grid = section?.querySelector<HTMLElement>("[data-collection-grid]");
  if (!section || !grid) return;
  const cards = () => Array.from(grid.querySelectorAll<HTMLElement>("[data-product]"));
  const filters = Array.from(section.querySelectorAll<HTMLButtonElement>("[data-filter]"));
  const count = section.querySelector<HTMLElement>("[data-collection-count]")!;
  // From here on the details live in the sheet, not under each card.
  section.dataset.ready = "";

  let swap: Animation | undefined;

  const apply = (button: HTMLButtonElement) => {
    const step = button.dataset.filter!;
    cards().forEach((card) => {
      card.hidden = !!step && card.dataset.step !== step;
      card.classList.remove("is-entering");
      if (!card.hidden && !REDUCED_MOTION) {
        void card.offsetWidth;
        card.classList.add("is-entering");
      }
    });
    const shown = cards().filter((c) => !c.hidden).length;
    count.textContent = shown === 1 ? "1 produto" : `${shown} produtos`;
    // Keep the filters in view when the list gets shorter.
    if (section.getBoundingClientRect().top < 0) section.scrollIntoView({ block: "start" });
  };

  filters.forEach((button) => {
    button.addEventListener("click", () => {
      if (button.getAttribute("aria-pressed") === "true") return;
      filters.forEach((b) => b.setAttribute("aria-pressed", String(b === button)));
      // On a phone the filters scroll sideways: bring the chosen one into view.
      const rail = button.parentElement!;
      rail.scrollTo({ left: button.offsetLeft - rail.offsetLeft - 24, behavior: REDUCED_MOTION ? "auto" : "smooth" });
      if (REDUCED_MOTION) return apply(button);
      // The old selection fades away before the new one rises.
      swap?.cancel();
      const fade = (swap = grid.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 350, easing: "ease", fill: "forwards" }));
      fade.onfinish = () => {
        apply(button);
        fade.cancel();
      };
    });
  });

  initSheet(section, grid, cards);
}

/** One sheet for every product; arrows walk through whatever is filtered in. */
function initSheet(section: HTMLElement, grid: HTMLElement, cards: () => HTMLElement[]) {
  const sheet = section.querySelector<HTMLDialogElement>("[data-sheet]")!;
  const find = <T extends Element = HTMLElement>(name: string) => sheet.querySelector<T>(`[data-sheet-${name}]`)!;
  const photo = find<HTMLImageElement>("photo");
  const pending = find("pending");
  let current: HTMLElement | null = null;

  // The photograph being left stays on top and dissolves into the new one.
  const dissolve = () => {
    if (REDUCED_MOTION || !sheet.open) return;
    const ghost = photo.cloneNode() as HTMLImageElement;
    ghost.removeAttribute("data-sheet-photo");
    ghost.alt = "";
    photo.parentElement!.append(ghost);
    ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 520, easing: "ease", fill: "forwards" }).onfinish = () =>
      ghost.remove();
    find("body").animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, easing: "ease" });
  };

  const fill = (card: HTMLElement) => {
    dissolve();
    current = card;
    // The studio photograph, the one catalogue picture or the cut-out; a
    // product whose picture is not made yet says so instead.
    const image = (name: string) => card.querySelector<HTMLImageElement>(name);
    const source = image(".product__photo") ?? image(".product__shot") ?? image(".product__cutout");
    photo.hidden = !source;
    pending.hidden = !!source;
    if (source) {
      photo.src = source.getAttribute("src")!;
      photo.alt = (image(".product__cutout") ?? source).alt;
      photo.classList.toggle("is-cutout", source.classList.contains("product__cutout"));
    } else {
      photo.removeAttribute("src");
      photo.alt = "";
    }
    find("step").textContent = card.querySelector(".product__step")!.textContent!.trim();
    // The name's last word (or its factor, "FPS 50") set apart in ochre.
    const words = card.querySelector(".product__name")!.textContent!.trim().split(" ");
    const tail = document.createElement("em");
    tail.textContent = words.pop()!;
    find("name").replaceChildren(words.length ? words.join(" ") + " " : "", tail);
    find("price").textContent = card.querySelector(".product__price")!.textContent;
    const part = (name: string) => card.querySelector(name)!;
    find("lead").innerHTML = part(".product__lead").outerHTML;
    find("facts").innerHTML = part(".product__facts").outerHTML;
    find("highlights").innerHTML = part(".product__highlights").innerHTML;
    const shown = cards().filter((c) => !c.hidden);
    const position = find("position");
    position.textContent = `${shown.indexOf(card) + 1} de ${shown.length}`;
    // Walking the sheet, the new place in the list rolls up into view.
    if (sheet.open && !REDUCED_MOTION) {
      position.animate([{ opacity: 0, translate: "0 0.7em" }, { opacity: 1, translate: "0 0" }], {
        duration: 420,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      });
    }
    // The card's plus turns into a cross while its product is open.
    grid.querySelector(".is-open")?.classList.remove("is-open");
    card.classList.add("is-open");
    find("walk").hidden = shown.length < 2;
    find("body").scrollTop = 0;
    sheet.scrollTop = 0;
  };

  const walk = (by: number) => {
    const shown = cards().filter((c) => !c.hidden);
    if (!current || shown.length < 2) return;
    fill(shown[(shown.indexOf(current) + by + shown.length) % shown.length]);
  };

  grid.addEventListener("click", (event) => {
    const button = (event.target as Element).closest("[data-product-open]");
    if (!button) return;
    fill(button.closest<HTMLElement>("[data-product]")!);
    sheet.showModal();
    sheet.scrollTop = 0;
  });
  // The sheet leaves the way it came instead of vanishing.
  let closing = false;
  const dismiss = () => {
    if (closing) return;
    if (REDUCED_MOTION) return sheet.close();
    closing = true;
    grid.querySelector(".is-open")?.classList.remove("is-open");
    sheet.classList.add("is-closing");
    const leave = sheet.animate([{ opacity: 1, translate: "0 0" }, { opacity: 0, translate: "0 2rem" }], {
      duration: 600,
      easing: "cubic-bezier(0.45, 0, 0.15, 1)",
      fill: "forwards",
    });
    leave.onfinish = () => {
      sheet.close();
      sheet.classList.remove("is-closing");
      leave.cancel();
      closing = false;
    };
  };
  sheet.addEventListener("cancel", (event) => {
    event.preventDefault();
    dismiss();
  });
  find("close").addEventListener("click", dismiss);
  find("prev").addEventListener("click", () => walk(-1));
  find("next").addEventListener("click", () => walk(1));
  sheet.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft") walk(-1);
    if (event.key === "ArrowRight") walk(1);
  });
  // A click on the backdrop lands on the dialog itself.
  sheet.addEventListener("click", (event) => {
    if (event.target === sheet) dismiss();
  });
  // Leave the reader beside the product they ended on.
  sheet.addEventListener("close", () => {
    grid.querySelector(".is-open")?.classList.remove("is-open");
    current?.querySelector<HTMLElement>("[data-product-open]")?.focus({ preventScroll: true });
    current?.scrollIntoView({ block: "nearest" });
  });
}
