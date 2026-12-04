const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function initNewsletter() {
  const form = document.querySelector<HTMLFormElement>("[data-newsletter]");
  const msg = form?.querySelector<HTMLElement>("[data-newsletter-msg]");
  if (!form || !msg) return;

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const input = form.querySelector<HTMLInputElement>("input[name='email']")!;
    const value = input.value.trim();

    if (!EMAIL_RE.test(value)) {
      msg.textContent = "Digite um e-mail válido para continuar.";
      msg.dataset.state = "error";
      input.focus();
      return;
    }

    msg.textContent = "Pronto — você está na lista. Em breve, novidades da AURELLE.";
    msg.dataset.state = "success";
    form.reset();
  });
}
