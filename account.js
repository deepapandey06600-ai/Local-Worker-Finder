// My Account dashboard: profile edit, favourites, bookings, job requests, worker profile.
let me = null;
const msg = document.getElementById("account-message");

async function api(path, opts) {
  const r = await fetch(path, opts);
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "Request failed.");
  return d;
}
function pill(s) { return '<span class="pill ' + escapeHtml(s) + '">' + escapeHtml(s) + "</span>"; }

async function init() {
  try {
    const d = await fetch("/api/me").then((r) => r.json());
    me = d.user;
    if (!me) { window.location.href = "/login.html"; return; }
  } catch (e) { window.location.href = "/login.html"; return; }
  document.getElementById("welcome-title").textContent = "Welcome, " + me.name;
  document.getElementById("profile-name").textContent = me.name;
  document.getElementById("profile-email").textContent = me.email;
  document.getElementById("profile-role").textContent = me.role;
  document.getElementById("new-name").value = me.name;
  msg.textContent = "";
  if (me.role === "customer") {
    document.getElementById("favs-panel").classList.remove("hidden");
    document.getElementById("my-bookings-panel").classList.remove("hidden");
    await loadFavs(); await loadMyBookings();
  } else if (me.role === "worker") {
    document.getElementById("job-requests-panel").classList.remove("hidden");
    document.getElementById("worker-profile-panel").classList.remove("hidden");
    await loadWorkerProfile(); await loadJobRequests();
  } else if (me.role === "admin") {
    msg.textContent = "You are an admin — manage the site from the Admin dashboard.";
  }
}
async function loadFavs() {
  const grid = document.getElementById("fav-grid");
  try {
    const favs = await api("/api/favorites/details");
    document.getElementById("fav-empty").classList.toggle("hidden", favs.length > 0);
    grid.innerHTML = favs.map((w) =>
      '<article class="worker-card"><div class="worker-photo" style="--photo-bg:' + escapeHtml(w.background || "#e7f0e5") + '"><span>' + escapeHtml(w.emoji || "🧑‍🔧") + '</span><span class="verified">✓ Verified</span></div>' +
      '<div class="worker-info"><h3 class="worker-name">' + escapeHtml(w.name) + '</h3><p class="worker-role">' + escapeHtml(w.service) + " · " + escapeHtml(w.area) + '</p>' +
      '<p>' + (w.avg_rating == null ? "No reviews yet" : "★ " + Number(w.avg_rating).toFixed(1) + " (" + (Number(w.review_count) || 0) + ")") + " · ₹" + Number(w.price) + " / visit</p>" +
      '<div class="card-actions"><button class="btn" type="button" data-book-fav="' + Number(w.id) + '" data-name="' + escapeHtml(w.name) + '" data-service="' + escapeHtml(w.service) + '" data-price="' + Number(w.price) + '">Book</button>' +
      '<button class="btn btn-danger" type="button" data-remove-fav="' + Number(w.id) + '">Remove</button></div></div></article>').join("");
    grid.querySelectorAll("[data-book-fav]").forEach((b) => b.addEventListener("click", () => openBook(b)));
    grid.querySelectorAll("[data-remove-fav]").forEach((b) => b.addEventListener("click", async () => {
      b.disabled = true;
      try { await api("/api/favorites/" + b.dataset.removeFav, { method: "DELETE" }); showToast("Removed from favourites.", "ok"); await loadFavs(); }
      catch (e) { showToast(e.message, "err"); b.disabled = false; }
    }));
  } catch (e) { grid.innerHTML = "<p>" + escapeHtml(e.message) + "</p>"; }
}
function bookingTimeline(b) {
  const created = String(b.created_at || "").slice(0, 10);
  const updated = String(b.updated_at || "").slice(0, 10);
  const steps = [{ key: "requested", label: "Requested", date: created }];
  if (b.status === "accepted" || b.status === "completed") steps.push({ key: "accepted", label: "Accepted", date: b.status === "accepted" ? updated : "" });
  if (b.status === "completed") steps.push({ key: "completed", label: "Completed", date: updated });
  if (b.status === "declined") steps.push({ key: "declined", label: "Declined", date: updated });
  if (b.status === "cancelled") steps.push({ key: "cancelled", label: "Cancelled", date: updated });
  if (b.status === "requested") steps.push({ key: "waiting", label: "Waiting for worker", date: "" });
  if (b.status === "accepted") steps.push({ key: "visit", label: "Visit on " + b.requested_date, date: "" });
  return '<ol class="timeline">' + steps.map((st, i) =>
    '<li class="timeline-step' + (i === steps.length - 1 ? " current" : " done") + '">' +
    '<span class="timeline-dot" aria-hidden="true"></span><span><b>' + escapeHtml(st.label) + "</b>" +
    (st.date ? '<br /><span class="timeline-date">' + escapeHtml(st.date) + "</span>" : "") + "</span></li>").join("") + "</ol>";
}
async function loadMyBookings() {
  const body = document.getElementById("my-bookings-body");
  try {
    const bookings = await api("/api/bookings");
    document.getElementById("my-bookings-empty").classList.toggle("hidden", bookings.length > 0);
    body.innerHTML = bookings.map((b) => {
      let actions = "";
      if (["requested", "accepted"].includes(b.status)) {
        actions = '<button class="btn btn-danger btn-sm" type="button" data-cancel="' + Number(b.id) + '">Cancel</button>';
      }
      if (["completed", "cancelled", "declined"].includes(b.status) && b.worker_id) {
        actions += ' <button class="btn btn-sm" type="button" data-book-again="' + Number(b.worker_id) +
          '" data-name="' + escapeHtml(b.worker_name || "Worker") + '" data-service="' + escapeHtml(b.service || "") +
          '" data-price="' + Number(b.worker_price || 0) + '" data-desc="' + escapeHtml(b.description || "") + '">Book again</button>';
      }
      return "<tr><td><b>" + escapeHtml(b.worker_name || "Worker") + "</b><br /><span style='color:var(--muted)'>" + escapeHtml(b.service || "") + "</span></td>" +
        "<td>" + escapeHtml(b.requested_date) + "</td><td>" + escapeHtml(b.description) + bookingTimeline(b) + "</td><td>" + pill(b.status) + "</td>" +
        "<td>" + actions + "</td></tr>";
    }).join("");
    body.querySelectorAll("[data-cancel]").forEach((btn) => btn.addEventListener("click", async () => {
      if (!confirm("Cancel this booking?")) return;
      btn.disabled = true;
      try { await api("/api/bookings/" + btn.dataset.cancel, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: "cancelled" }) }); showToast("Booking cancelled.", "ok"); await loadMyBookings(); }
      catch (e) { showToast(e.message, "err"); btn.disabled = false; }
    }));
    body.querySelectorAll("[data-book-again]").forEach((btn) => btn.addEventListener("click", () => openBook(btn)));
  } catch (e) { body.innerHTML = "<tr><td colspan='5'>" + escapeHtml(e.message) + "</td></tr>"; }
}
async function loadJobRequests() {
  const body = document.getElementById("job-requests-body");
  try {
    const bookings = await api("/api/bookings");
    document.getElementById("job-requests-empty").classList.toggle("hidden", bookings.length > 0);
    body.innerHTML = bookings.map((b) => {
      let actions = "";
      if (b.status === "requested") actions = '<button class="btn btn-sm" type="button" data-bk="' + Number(b.id) + '" data-st="accepted">Accept</button> <button class="btn btn-danger btn-sm" type="button" data-bk="' + Number(b.id) + '" data-st="declined">Decline</button>';
      else if (b.status === "accepted") actions = '<button class="btn btn-sm" type="button" data-bk="' + Number(b.id) + '" data-st="completed">Mark complete</button>';
      return "<tr><td><b>" + escapeHtml(b.customer_name || "Customer") + "</b><br /><span style='color:var(--muted)'>" + escapeHtml(b.customer_email || "") + "</span></td>" +
        "<td>" + escapeHtml(b.requested_date) + "</td><td>" + escapeHtml(b.description) + "</td><td>" + pill(b.status) + "</td><td>" + actions + "</td></tr>";
    }).join("");
    body.querySelectorAll("[data-bk]").forEach((btn) => btn.addEventListener("click", async () => {
      btn.disabled = true;
      try { await api("/api/bookings/" + btn.dataset.bk, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: btn.dataset.st }) }); showToast("Booking " + btn.dataset.st + ".", "ok"); await loadJobRequests(); }
      catch (e) { showToast(e.message, "err"); btn.disabled = false; }
    }));
  } catch (e) { body.innerHTML = "<tr><td colspan='5'>" + escapeHtml(e.message) + "</td></tr>"; }
}
async function loadWorkerProfile() {
  try {
    const w = await api("/api/worker/profile");
    document.getElementById("wp-service").value = w.service;
    document.getElementById("wp-area").value = w.area;
    document.getElementById("wp-phone").value = w.phone;
    document.getElementById("wp-price").value = w.price;
    document.getElementById("worker-status-line").textContent = "Status: " + w.status + " · " +
      (w.avg_rating == null ? "No reviews yet" : "Rating ★ " + Number(w.avg_rating).toFixed(1) + " (" + (Number(w.review_count) || 0) + " reviews)");
    if (w.status === "pending") document.getElementById("worker-pending-panel").style.display = "block";
  } catch (e) {
    document.getElementById("worker-status-line").textContent = e.message;
  }
}
document.getElementById("edit-name-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = document.getElementById("new-name").value.trim();
  const m = document.getElementById("name-msg");
  if (name.length < 2) { m.textContent = "Name must be at least 2 characters."; m.className = "form-msg error"; return; }
  try {
    const d = await api("/api/me", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
    me = d.user; document.getElementById("profile-name").textContent = me.name;
    document.getElementById("welcome-title").textContent = "Welcome, " + me.name;
    m.textContent = "Saved."; m.className = "form-msg ok"; showToast("Name updated.", "ok");
    if (window.__headerInit) window.__headerInit();
  } catch (err) { m.textContent = err.message; m.className = "form-msg error"; }
});
document.getElementById("worker-profile-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const m = document.getElementById("wp-msg");
  const payload = { service: document.getElementById("wp-service").value, area: document.getElementById("wp-area").value, phone: document.getElementById("wp-phone").value.trim(), price: Number(document.getElementById("wp-price").value) };
  const wpLat = document.getElementById("wp-lat").value;
  const wpLng = document.getElementById("wp-lng").value;
  if (wpLat && wpLng) { payload.lat = Number(wpLat); payload.lng = Number(wpLng); }
  try {
    await api("/api/worker/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    m.textContent = "Saved."; m.className = "form-msg ok"; showToast("Worker profile updated.", "ok");
  } catch (err) { m.textContent = err.message; m.className = "form-msg error"; }
});
// Booking from My Account (same flow as the home page).
let bookingWorkerId = null;
function localDateString(d) {
  const dt = d || new Date();
  return dt.getFullYear() + "-" + String(dt.getMonth() + 1).padStart(2, "0") + "-" + String(dt.getDate()).padStart(2, "0");
}
function openBook(btn) {
  bookingWorkerId = Number(btn.dataset.bookFav || btn.dataset.bookAgain);
  document.getElementById("book-title").textContent = "Book " + btn.dataset.name;
  document.getElementById("book-worker-line").textContent = btn.dataset.service + (Number(btn.dataset.price) ? " · ₹" + btn.dataset.price + " / visit" : "");
  const m = document.getElementById("book-message"); m.textContent = ""; m.className = "form-msg";
  document.getElementById("book-desc").value = btn.dataset.desc || "";
  const dateInput = document.getElementById("book-date");
  dateInput.min = localDateString();
  dateInput.value = dateInput.min;
  document.getElementById("book-modal").classList.remove("hidden");
  dateInput.focus();
}
function closeBook() { document.getElementById("book-modal").classList.add("hidden"); bookingWorkerId = null; }
document.getElementById("book-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!bookingWorkerId) return;
  const date = document.getElementById("book-date").value;
  const desc = document.getElementById("book-desc").value.trim();
  const m = document.getElementById("book-message");
  if (!date) { m.textContent = "Choose a date."; m.className = "form-msg error"; return; }
  if (date < localDateString()) { m.textContent = "Date cannot be in the past."; m.className = "form-msg error"; return; }
  if (desc.length < 5) { m.textContent = "Describe the job (at least 5 characters)."; m.className = "form-msg error"; return; }
  const submit = document.getElementById("book-submit"); submit.disabled = true; submit.textContent = "Sending…";
  try {
    await api("/api/bookings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ workerId: bookingWorkerId, requestedDate: date, description: desc }) });
    showToast("Booking request sent!", "ok");
    closeBook();
    await loadMyBookings();
  } catch (err) { m.textContent = err.message; m.className = "form-msg error"; }
  finally { submit.disabled = false; submit.textContent = "Send booking request"; }
});
document.getElementById("book-cancel").addEventListener("click", closeBook);
document.getElementById("book-modal").addEventListener("click", (e) => { if (e.target === document.getElementById("book-modal")) closeBook(); });

// Worker profile: "Use my location" stores coordinates with the profile edit.
document.getElementById("wp-use-location").addEventListener("click", () => {
  const status = document.getElementById("wp-location-status");
  const btn = document.getElementById("wp-use-location");
  if (!navigator.geolocation) { status.textContent = "Your browser does not support location. Pick your area above."; return; }
  btn.disabled = true; btn.textContent = "Finding your location…";
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      document.getElementById("wp-lat").value = pos.coords.latitude;
      document.getElementById("wp-lng").value = pos.coords.longitude;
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

init();
