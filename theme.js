// Dark mode toggle (v5): persists in localStorage, respects prefers-color-scheme first visit.
(function () {
  var KEY = "lwf-theme";
  function stored() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function systemTheme() {
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  function current() { return document.documentElement.getAttribute("data-theme") || stored() || systemTheme(); }
  function apply(theme, save) {
    document.documentElement.setAttribute("data-theme", theme);
    if (save) { try { localStorage.setItem(KEY, theme); } catch (e) {} }
    document.querySelectorAll(".theme-toggle").forEach(function (btn) {
      var dark = theme === "dark";
      btn.setAttribute("aria-pressed", String(dark));
      btn.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
      btn.title = dark ? "Switch to light mode" : "Switch to dark mode";
      var icon = btn.querySelector(".theme-icon");
      if (icon) icon.textContent = dark ? "☀" : "☾";
      var label = btn.querySelector(".theme-label");
      if (label) label.textContent = dark ? "Light" : "Dark";
    });
  }
  // Apply immediately (also done inline in <head> to avoid a flash).
  apply(stored() || systemTheme(), false);
  function wire() {
    apply(current(), false);
    document.querySelectorAll(".theme-toggle").forEach(function (btn) {
      if (btn.dataset.themeWired) return;
      btn.dataset.themeWired = "1";
      btn.addEventListener("click", function () {
        apply(current() === "dark" ? "light" : "dark", true);
      });
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wire);
  else wire();
  window.__applyTheme = apply;
})();
