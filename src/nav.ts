const SMALL = window.matchMedia("(max-width: 820px)");

export function initNav() {
  const header = document.querySelector<HTMLElement>("[data-header]");
  const toggle = document.querySelector<HTMLButtonElement>("[data-nav-toggle]");
  const mobileNav = document.querySelector<HTMLElement>("[data-mobile-nav]");
  const label = toggle?.querySelector<HTMLElement>(".sr-only");
  if (!header || !toggle || !mobileNav) return;

  const isOpen = () => toggle.getAttribute("aria-expanded") === "true";

  const setOpen = (open: boolean) => {
    toggle.setAttribute("aria-expanded", String(open));
    mobileNav.classList.toggle("is-open", open);
    if (label) label.textContent = open ? "Fechar menu" : "Abrir menu";
    if (open) setTucked(false);
  };

  toggle.addEventListener("click", () => setOpen(!isOpen()));

  mobileNav.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => setOpen(false)));

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") setOpen(false);
  });

  /*
   * On phones the fixed bar takes a real share of the screen: it tucks away
   * while reading down and comes back as soon as the page moves up. It never
   * hides with the menu open or while focus is inside it.
   */
  const root = document.documentElement;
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
