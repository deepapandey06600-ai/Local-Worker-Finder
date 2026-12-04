// Premium register: customer/worker toggle, worker fields required only for workers.
const form = document.getElementById("register-form");
const roleInput = document.getElementById("role");
const segCustomer = document.getElementById("seg-customer");
const segWorker = document.getElementById("seg-worker");
const workerFields = document.getElementById("worker-fields");
const msg = document.getElementById("register-message");
const submitBtn = document.getElementById("register-submit");
const pwInput = document.getElementById("password");
const yearEl = document.getElementById("year"); if (yearEl) yearEl.textContent = new Date().getFullYear();
const workerInputs = ["service", "area", "phone", "price"].map((id) => document.getElementById(id));

fetch("/api/me").then((r) => r.json()).then(({ user }) => {
  if (user) window.location.href = user.role === "admin" ? "/admin.html" : "/index.html";
}).catch(() => {});

function setRole(role) {
  roleInput.value = role;
  segCustomer.classList.toggle("active", role === "customer");
  segWorker.classList.toggle("active", role === "worker");
  workerFields.classList.toggle("hidden", role !== "worker");
  workerInputs.forEach((i) => { i.required = role === "worker"; });
}
segCustomer.addEventListener("click", () => setRole("customer"));
segWorker.addEventListener("click", () => setRole("worker"));
document.getElementById("toggle-pw").addEventListener("click", (e) => {
  const show = pwInput.type === "password"; pwInput.type = show ? "text" : "password";
  e.currentTarget.textContent = show ? "🙈" : "👁";
});
setRole("customer");

// Fill the area list from the server (falls back to the options already in the HTML).
fetch("/api/areas").then((r) => r.json()).then((areas) => {
  const sel = document.getElementById("area");
  if (!sel || !Array.isArray(areas) || !areas.length) return;
  const current = sel.value;
  sel.innerHTML = '<option value="">Choose your area…</option>' + areas.map((a) => "<option>" + a.area + "</option>").join("");
  if (current) sel.value = current;
}).catch(() => {});

// "Use my location" stores coordinates with the registration; the server
// uses them for the new profile, otherwise it uses the chosen area.
document.getElementById("use-my-location").addEventListener("click", () => {
  const status = document.getElementById("reg-location-status");
  const btn = document.getElementById("use-my-location");
  if (!navigator.geolocation) { status.textContent = "Your browser does not support location. Pick your area above."; return; }
  btn.disabled = true; btn.textContent = "Finding your location…";
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      document.getElementById("reg-lat").value = pos.coords.latitude;
      document.getElementById("reg-lng").value = pos.coords.longitude;
      status.textContent = "Location set — your profile will appear near you on the map.";
      btn.disabled = false; btn.textContent = "📍 Use my location";
    },
    () => {
      status.textContent = "Could not get your location. Pick your area above.";
      btn.disabled = false; btn.textContent = "📍 Use my location";
    },
    { timeout: 10000 }
  );
});

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const data = {
    name: document.getElementById("name").value.trim(),
    email: document.getElementById("email").value.trim(),
    password: pwInput.value,
    role: roleInput.value
  };
  if (data.name.length < 2) { msg.textContent = "Enter your full name."; msg.className = "form-msg error"; return; }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) { msg.textContent = "Enter a valid email address."; msg.className = "form-msg error"; return; }
  if (data.password.length < 8) { msg.textContent = "Password must be at least 8 characters."; msg.className = "form-msg error"; return; }
  if (data.role === "worker") {
    data.service = document.getElementById("service").value;
    data.area = document.getElementById("area").value.trim();
    const regLat = document.getElementById("reg-lat").value;
    const regLng = document.getElementById("reg-lng").value;
    if (regLat && regLng) { data.lat = Number(regLat); data.lng = Number(regLng); }
    data.phone = document.getElementById("phone").value.trim();
    data.price = Number(document.getElementById("price").value);
    if (!data.service || !data.area || !data.phone || !Number.isFinite(data.price) || data.price <= 0) {
      msg.textContent = "Workers must provide service, area, phone, and a valid price."; msg.className = "form-msg error"; return;
    }
  }
  submitBtn.disabled = true; submitBtn.textContent = "Creating your account…"; msg.textContent = ""; msg.className = "form-msg";
  try {
    const r = await fetch("/api/register", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || "Registration failed.");
    msg.textContent = d.message + " Redirecting to login…"; msg.className = "form-msg ok";
    form.reset(); setRole("customer");
    setTimeout(() => { window.location.href = "/login.html"; }, 1200);
  } catch (err) {
    msg.textContent = err.message || "Could not connect to the server."; msg.className = "form-msg error";
    submitBtn.disabled = false; submitBtn.textContent = "Create account →";
  }
});
