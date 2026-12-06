const SMALL = window.matchMedia("(max-width: 820px)");
const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/*
 * The global navigation: the brand, three places and one action. On phones
 * the links open as a full sheet over the page. The link of the section on
 * screen is marked as the current one, in both lists.
 */
export function initNav() {
  const header = document.querySelector<HTMLElement>("[data-header]");
  const toggle = document.querySelector<HTMLButtonElement>("[data-nav-toggle]");
  const sheet = document.querySelector<HTMLElement>("[data-mobile-nav]");
  const label = document.querySelector<HTMLElement>("[data-nav-toggle-label]");
  if (!header || !toggle || !sheet) return;
  const root = document.documentElement;

  const isOpen = () => toggle.getAttribute("aria-expanded") === "true";
  let closing = 0;

  const setOpen = (open: boolean, { restoreFocus = true } = {}) => {
    if (open === isOpen()) return;
    toggle.setAttribute("aria-expanded", String(open));
    if (label) label.textContent = open ? "Fechar" : "Menu";
    root.classList.toggle("nav-open", open);
    window.clearTimeout(closing);
    if (open) {
      setTucked(false);
      sheet.hidden = false;
      // One frame later, so the sheet's entrance can run from its closed state.
      requestAnimationFrame(() => sheet.classList.add("is-open"));
      sheet.querySelector<HTMLElement>("a")?.focus({ preventScroll: true });
    } else {
      sheet.classList.remove("is-open");
      closing = window.setTimeout(() => (sheet.hidden = true), REDUCED_MOTION ? 0 : 450);
      if (restoreFocus) toggle.focus({ preventScroll: true });
    }
  };

  toggle.addEventListener("click", () => setOpen(!isOpen()));
  sheet.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => setOpen(false, { restoreFocus: false })));

  window.addEventListener("keydown", (e) => {
    if (!isOpen()) return;
    if (e.key === "Escape") {
      setOpen(false);
      return;
    }
    // Keep Tab inside the open sheet and its close button.
    if (e.key !== "Tab") return;
    const stops = [toggle, ...sheet.querySelectorAll<HTMLElement>("a")];
    const first = stops[0];
    const last = stops[stops.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });
  const SHEET = window.matchMedia("(max-width: 980px)");
  SHEET.addEventListener("change", () => {
    if (!SHEET.matches) setOpen(false, { restoreFocus: false });
  });

  /* Where the reader is: the section crossing the middle of the screen. */
  const links = Array.from(document.querySelectorAll<HTMLAnchorElement>("[data-nav-link]"));
  const owner: Record<string, string> = { hero: "hero", story: "hero", colecao: "colecao", essencia: "essencia", rotina: "rotina" };
  const sections = Object.keys(owner)
    .map((id) => document.getElementById(id))
    .filter((el): el is HTMLElement => !!el);
  let current = "";
  const mark = (id: string) => {
    if (id === current) return;
    current = id;
    links.forEach((link) => {
      if (link.dataset.navLink === id) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    });
  };
  const seen = new Map<Element, boolean>();
  const spy = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => seen.set(entry.target, entry.isIntersecting));
      const hit = sections.find((el) => seen.get(el));
      if (hit) mark(owner[hit.id]);
    },
    { rootMargin: "-50% 0px -50% 0px" },
  );
  sections.forEach((el) => spy.observe(el));
  mark("hero");

  /*
   * On phones the fixed bar takes a real share of the screen: it tucks away
   * while reading down and comes back as soon as the page moves up. It never
   * hides with the menu open or while focus is inside it.
   */
  function setTucked(tucked: boolean) {
    root.classList.toggle("header-tucked", tucked);
  }

  let lastY = window.scrollY;
  let frame = 0;
  const onScroll = () => {
    frame = 0;
    const y = window.scrollY;
    const delta = y - lastY;
    if (!SMALL.matches || y < 120 || isOpen() || header.contains(document.activeElement)) {
      setTucked(false);
      lastY = y;
    } else if (Math.abs(delta) > 8) {
      setTucked(delta > 0);
      lastY = y;
    }
  };
  window.addEventListener(
    "scroll",
    () => {
      if (!frame) frame = requestAnimationFrame(onScroll);
    },
    { passive: true },
  );
  header.addEventListener("focusin", () => setTucked(false));
  SMALL.addEventListener("change", onScroll);
}
