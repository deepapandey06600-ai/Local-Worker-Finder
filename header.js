// Shared dynamic header: auth state, role badge, Home / My Account / Admin / Log out.
(function () {
  function esc(v) { return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function initial(name) { return esc(String(name || "?").trim().charAt(0).toUpperCase() || "?"); }
  async function init() {
    var host = document.getElementById("header-auth");
    if (!host) return;
    var user = null;
    try { var r = await fetch("/api/me"); var d = await r.json(); user = d.user || null; } catch (e) { user = null; }
    var adminLink = document.getElementById("nav-admin");
    if (adminLink) adminLink.classList.toggle("hidden", !(user && user.role === "admin"));
    var acctLink = document.getElementById("nav-account");
    if (acctLink) acctLink.classList.toggle("hidden", !user);
    if (!user) {
      host.innerHTML = '<a class="btn btn-ghost btn-sm" href="login.html">Log in</a><a class="btn btn-sm" href="register.html">Create account</a>';
      return;
    }
    host.innerHTML =
      '<span class="user-chip"><span class="avatar">' + initial(user.name) + '</span>' +
      '<span class="user-name">' + esc(user.name) + '</span>' +
      '<span class="role-badge ' + esc(user.role) + '">' + esc(user.role) + '</span></span>' +
      '<button class="btn btn-ghost btn-sm" type="button" id="logout-btn">Log out</button>';
    var btn = document.getElementById("logout-btn");
    if (btn) btn.addEventListener("click", async function () {
      btn.disabled = true; btn.textContent = "Logging out…";
      try { await fetch("/api/logout", { method: "POST" }); } catch (e) {}
      window.location.href = "/login.html";
    });
  }
  document.addEventListener("DOMContentLoaded", init);
  window.__headerInit = init;
})();
function showToast(msg, kind) {
  var wrap = document.getElementById("toast-wrap");
  if (!wrap) { wrap = document.createElement("div"); wrap.id = "toast-wrap"; wrap.className = "toast-wrap"; document.body.appendChild(wrap); }
  var t = document.createElement("div");
  t.className = "toast " + (kind || "");
  t.textContent = msg;
  wrap.appendChild(t);
  setTimeout(function () { t.remove(); }, 3500);
}
function escapeHtml(v) { return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
