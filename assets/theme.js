// Load before stylesheets so the saved choice is applied before first paint.
(() => {
  const key = "osauer-theme";
  const root = document.documentElement;
  const system = matchMedia("(prefers-color-scheme: dark)");
  const valid = value => ["system", "dark", "light"].includes(value);
  let preference = "system";
  try {
    const saved = localStorage.getItem(key);
    if (valid(saved)) preference = saved;
  } catch { /* The selector still works when browser storage is unavailable. */ }

  function apply() {
    const theme = preference === "system" ? (system.matches ? "dark" : "light") : preference;
    root.dataset.theme = theme;
    root.dataset.themePreference = preference;
    for (const source of document.querySelectorAll("source[data-theme-source]")) {
      source.media = theme === "dark" ? (source.dataset.media || "all") : "not all";
    }
    for (const input of document.querySelectorAll("[data-theme-control] input")) {
      input.checked = input.value === preference;
    }
    window.dispatchEvent(new CustomEvent("site-theme-change", {detail: {theme, preference}}));
  }

  apply();
  system.addEventListener("change", () => {
    if (preference === "system") apply();
  });
  window.addEventListener("storage", event => {
    if (event.key !== key && event.key !== null) return;
    preference = valid(event.newValue) ? event.newValue : "system";
    apply();
  });

  function connectControls() {
    for (const control of document.querySelectorAll("[data-theme-control]")) {
      control.hidden = false;
      control.addEventListener("change", event => {
        const input = event.target;
        if (!input.matches("input[type=radio]") || !valid(input.value)) return;
        preference = input.value;
        try {
          if (preference === "system") localStorage.removeItem(key);
          else localStorage.setItem(key, preference);
        } catch { /* Keep the current-page choice even without persistence. */ }
        apply();
      });
    }
    apply();
  }
  function connectCopyButtons() {
    if (!navigator.clipboard?.writeText) return;
    for (const pre of document.querySelectorAll(".terminal pre, .doc pre, pre.copyable, .code-block pre")) {
      const host = pre.closest(".terminal, .code-block") || pre;
      if (host.querySelector(".copy-code-btn")) continue;
      if (getComputedStyle(host).position === "static") host.style.position = "relative";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "copy-code-btn";
      btn.textContent = "Copy";
      btn.setAttribute("aria-label", "Copy code to clipboard");
      let resetTimer;
      btn.addEventListener("click", async () => {
        const raw = (pre.innerText || pre.textContent || "").trim();
        const text = raw.split("\n").map(line => line.replace(/^\$\s+/, "")).join("\n");
        try {
          await navigator.clipboard.writeText(text);
          btn.textContent = "Copied";
          btn.dataset.copied = "true";
          clearTimeout(resetTimer);
          resetTimer = setTimeout(() => {
            btn.textContent = "Copy";
            delete btn.dataset.copied;
          }, 1800);
        } catch {
          btn.textContent = "Copy failed";
          clearTimeout(resetTimer);
          resetTimer = setTimeout(() => { btn.textContent = "Copy"; }, 1800);
        }
      });
      host.append(btn);
    }
  }

  function connectAll() {
    connectControls();
    connectCopyButtons();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", connectAll);
  else connectAll();
})();
