// Premium login: redirect if already logged in, show/hide password, inline errors, loading, demo fill.
const form = document.getElementById("login-form");
const emailInput = document.getElementById("email");
const pwInput = document.getElementById("password");
const msg = document.getElementById("login-message");
const submitBtn = document.getElementById("login-submit");
const toggleBtn = document.getElementById("toggle-pw");
const yearEl = document.getElementById("year"); if (yearEl) yearEl.textContent = new Date().getFullYear();

fetch("/api/me").then((r) => r.json()).then(({ user }) => {
  if (user) window.location.href = user.role === "admin" ? "/admin.html" : "/index.html";
}).catch(() => {});

toggleBtn.addEventListener("click", () => {
  const show = pwInput.type === "password";
  pwInput.type = show ? "text" : "password";
  toggleBtn.textContent = show ? "🙈" : "👁";
  toggleBtn.setAttribute("aria-label", show ? "Hide password" : "Show password");
  pwInput.focus();
});
document.querySelectorAll(".demo-btn").forEach((b) => b.addEventListener("click", () => {
  emailInput.value = b.dataset.email; pwInput.value = b.dataset.password;
  msg.textContent = "Demo account filled — press Log in."; msg.className = "form-msg ok";
  emailInput.focus();
}));
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = emailInput.value.trim(), password = pwInput.value;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { msg.textContent = "Enter a valid email address."; msg.className = "form-msg error"; emailInput.focus(); return; }
  if (!password) { msg.textContent = "Enter your password."; msg.className = "form-msg error"; pwInput.focus(); return; }
  submitBtn.disabled = true; submitBtn.textContent = "Logging in…"; msg.textContent = ""; msg.className = "form-msg";
  try {
    const r = await fetch("/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || "Login failed.");
    msg.textContent = "Welcome back — taking you to the home page…"; msg.className = "form-msg ok";
    setTimeout(() => { window.location.href = d.user.role === "admin" ? "/admin.html" : "/index.html"; }, 400);
  } catch (err) {
    msg.textContent = err.message || "Could not connect to the server."; msg.className = "form-msg error";
    submitBtn.disabled = false; submitBtn.textContent = "Log in →";
  }
});
