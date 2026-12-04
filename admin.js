// Full admin dashboard: stats, Pending / All Workers / Users / Bookings tabs.
const msg = document.getElementById("admin-message");
async function api(path, opts) {
  const r = await fetch(path, opts);
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 || r.status === 403) { window.location.href = "/login.html"; throw new Error("Not authorised."); }
  if (!r.ok) throw new Error(d.error || "Request failed.");
  return d;
}
function pill(s) { return '<span class="pill ' + escapeHtml(s) + '">' + escapeHtml(s) + "</span>"; }

async function loadStats() {
  const s = await api("/api/admin/stats");
  document.getElementById("stat-users").textContent = s.users;
  document.getElementById("stat-approved").textContent = s.approvedWorkers;
  document.getElementById("stat-pending").textContent = s.pendingWorkers;
  document.getElementById("stat-bookings").textContent = s.bookings;
}
async function loadPending() {
  const list = document.getElementById("pending-workers");
  const workers = await api("/api/admin/pending-workers");
  document.getElementById("pending-empty").classList.toggle("hidden", workers.length > 0);
  list.innerHTML = workers.map((w) =>
    '<article class="worker-card"><div class="worker-info"><h3 class="worker-name">' + escapeHtml(w.name) + "</h3>" +
    "<p><b>Service:</b> " + escapeHtml(w.service) + "</p><p><b>Area:</b> " + escapeHtml(w.area) + "</p><p><b>Phone:</b> " + escapeHtml(w.phone) + "</p><p><b>Price:</b> ₹" + Number(w.price) + "</p>" +
    '<div class="card-actions"><button class="btn" type="button" data-id="' + Number(w.id) + '" data-status="approved">Approve</button>' +
    '<button class="btn btn-danger" type="button" data-id="' + Number(w.id) + '" data-status="rejected">Reject</button></div></div></article>').join("");
  list.querySelectorAll("[data-id]").forEach((b) => b.addEventListener("click", async () => {
    b.disabled = true;
    try {
      const d = await api("/api/admin/workers/" + b.dataset.id, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: b.dataset.status }) });
      showToast(d.message, "ok"); await refreshAll();
    } catch (e) { showToast(e.message, "err"); b.disabled = false; }
  }));
}
async function loadAllWorkers() {
  const body = document.getElementById("all-workers-body");
  const workers = await api("/api/admin/workers");
  body.innerHTML = workers.map((w) =>
    "<tr><td><b>" + escapeHtml(w.name) + "</b><br /><span style='color:var(--muted)'>" + escapeHtml(w.user_email || "") + "</span></td><td>" + escapeHtml(w.service) + "</td><td>" + escapeHtml(w.area) + "</td><td>₹" + Number(w.price) + "</td><td>" + pill(w.status) + "</td>" +
    '<td><button class="btn btn-danger btn-sm" type="button" data-del="' + Number(w.id) + '">Delete</button></td></tr>').join("");
  body.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", async () => {
    if (!confirm("Delete this worker profile? This cannot be undone.")) return;
    try { const d = await api("/api/admin/workers/" + b.dataset.del, { method: "DELETE" }); showToast(d.message, "ok"); await refreshAll(); }
    catch (e) { showToast(e.message, "err"); }
  }));
}
async function loadUsers() {
  const body = document.getElementById("users-body");
  const users = await api("/api/admin/users");
  body.innerHTML = users.map((u) =>
    "<tr><td><b>" + escapeHtml(u.name) + "</b></td><td>" + escapeHtml(u.email) + "</td><td>" + pill(u.role) + "</td><td>" + escapeHtml(u.created_at || "") + "</td></tr>").join("");
}
async function loadBookings() {
  const body = document.getElementById("bookings-body");
  const bookings = await api("/api/admin/bookings");
  document.getElementById("bookings-empty").classList.toggle("hidden", bookings.length > 0);
  body.innerHTML = bookings.map((b) =>
    "<tr><td>" + escapeHtml(b.customer_name || "—") + "</td><td>" + escapeHtml(b.worker_name || "—") + "<br /><span style='color:var(--muted)'>" + escapeHtml(b.service || "") + "</span></td><td>" + escapeHtml(b.requested_date) + "</td><td>" + escapeHtml(b.description) + "</td><td>" + pill(b.status) + "</td></tr>").join("");
}
async function refreshAll() {
  try {
    msg.textContent = "Loading dashboard…";
    await loadStats(); await loadPending(); await loadAllWorkers(); await loadUsers(); await loadBookings();
    msg.textContent = "";
  } catch (e) { msg.textContent = e.message; }
}
document.querySelectorAll(".tab").forEach((tab) => tab.addEventListener("click", () => {
  document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t === tab));
  ["pending", "workers", "users", "bookings"].forEach((k) => document.getElementById("tab-" + k).classList.toggle("hidden", k !== tab.dataset.tab));
}));
refreshAll();
