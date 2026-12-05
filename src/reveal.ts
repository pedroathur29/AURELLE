/** One-time fade-up as blocks enter the viewport. Without JS nothing hides. */
export function initReveal() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const groups = [
    ".collection__intro > *",
    ".collection__list > .product",
    ".essence__head > *",
    ".essence__lead, .essence__points > li, .essence__narrative",
    ".routine__head > *",
    ".need",
    ".footer__top > *",
  ];

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach(({ target, isIntersecting }) => {
        if (!isIntersecting) return;
        observer.unobserve(target);
        target.classList.add("is-in");
        // Hand the element back to its own hover transitions afterwards.
        window.setTimeout(() => target.classList.remove("reveal", "is-in"), 1500);
      });
    },
    { rootMargin: "0px 0px -8% 0px" },
  );

  groups.forEach((selector) => {
    document.querySelectorAll<HTMLElement>(selector).forEach((el, i) => {
      el.style.setProperty("--delay", (i % 4) * 0.1 + "s");
      el.classList.add("reveal");
      observer.observe(el);
    });
  });
}
