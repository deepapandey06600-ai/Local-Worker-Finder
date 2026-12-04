// Home page: search/filter/sort, real favourites, real booking modal, map + location.
let workers = [];
let allWorkersForStats = [];
let favIds = new Set();
let currentUser = null;
let favOnly = false;
let activeCategory = "All";
let bookingWorkerId = null;
let areas = [];
let userLocation = null; // { lat, lng } from geolocation, or null
let map = null;
let markersLayer = null;
let userMarker = null;
let markersById = {};

const workerGrid = document.getElementById("worker-grid");
const searchForm = document.getElementById("search-form");
const searchInput = document.getElementById("search-input");
const locationInput = document.getElementById("location-input");
const sortSelect = document.getElementById("sort-select");
const minPriceInput = document.getElementById("min-price");
const maxPriceInput = document.getElementById("max-price");
const resultsMessage = document.getElementById("results-message");
const emptyState = document.getElementById("empty-state");
const favOnlyBtn = document.getElementById("fav-only-btn");
const bookModal = document.getElementById("book-modal");
const bookForm = document.getElementById("book-form");
const bookDate = document.getElementById("book-date");
const bookDesc = document.getElementById("book-desc");
const bookMsg = document.getElementById("book-message");
const bookTitle = document.getElementById("book-title");
const bookLine = document.getElementById("book-worker-line");
const workersEyebrow = document.getElementById("workers-eyebrow");
const useLocationBtn = document.getElementById("use-location-btn");
const clearLocationBtn = document.getElementById("clear-location-btn");
const locationStatus = document.getElementById("location-status");

// Local date (YYYY-MM-DD) in the user's own timezone — never UTC, which can be yesterday in IST.
function localDateString(d) {
  const dt = d || new Date();
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const day = String(dt.getDate()).padStart(2, "0");
  return y + "-" + m + "-" + day;
}
function formatDistance(w) {
  if (w.distance_km != null) return Number(w.distance_km).toFixed(1) + " km away";
  return w.distance || "Nearby";
}

async function loadMe() {
  try { const r = await fetch("/api/me"); const d = await r.json(); currentUser = d.user || null; } catch (e) { currentUser = null; }
}
async function loadFavs() {
  favIds = new Set();
  if (!currentUser || currentUser.role !== "customer") return;
  try { const r = await fetch("/api/favorites"); if (r.ok) { const ids = await r.json(); favIds = new Set(ids.map(Number)); } } catch (e) {}
}
async function loadAreas() {
  try {
    const r = await fetch("/api/areas");
    if (!r.ok) return;
    areas = await r.json();
    const dl = document.getElementById("area-list");
    if (dl) dl.innerHTML = areas.map((a) => '<option value="' + escapeHtml(a.area) + '">').join("");
  } catch (e) { /* area list is a nicety; the worker list still works without it */ }
}
function updateHeroStats() {
  const countEl = document.getElementById("hero-worker-count");
  const avgEl = document.getElementById("hero-avg-rating");
  if (!countEl || !avgEl) return;
  if (!allWorkersForStats.length) { countEl.textContent = "—"; avgEl.textContent = "—"; return; }
  const total = allWorkersForStats.length;
  const avg = allWorkersForStats.reduce((s, w) => s + Number(w.rating || 0), 0) / total;
  countEl.textContent = String(total);
  avgEl.textContent = avg.toFixed(1) + " ★";
}
async function loadStats() {
  try {
    const r = await fetch("/api/workers");
    if (!r.ok) return;
    allWorkersForStats = await r.json();
    updateHeroStats();
  } catch (e) { /* hero stats stay as dashes; the list below still works */ }
}
function buildQuery() {
  const p = new URLSearchParams();
  const q = searchInput.value.trim(); if (q) p.set("q", q);
  const area = locationInput.value.trim(); if (area) p.set("area", area);
  if (activeCategory !== "All") p.set("service", activeCategory);
  if (sortSelect.value) p.set("sort", sortSelect.value);
  if (minPriceInput.value) p.set("minPrice", minPriceInput.value);
  if (maxPriceInput.value) p.set("maxPrice", maxPriceInput.value);
  if (userLocation) { p.set("lat", String(userLocation.lat)); p.set("lng", String(userLocation.lng)); }
  return p.toString();
}
async function loadWorkers() {
  resultsMessage.textContent = "Loading workers…";
  try {
    const r = await fetch("/api/workers?" + buildQuery());
    if (!r.ok) throw new Error("Could not load workers.");
    workers = await r.json();
    renderWorkers();
  } catch (e) {
    console.error(e);
    resultsMessage.textContent = "Could not load workers. Make sure the backend server is running.";
    workerGrid.innerHTML = ""; emptyState.classList.remove("hidden");
  }
}
function renderWorkers() {
  let list = workers.slice();
  if (favOnly) list = list.filter((w) => favIds.has(Number(w.id)));
  const isCustomer = currentUser && currentUser.role === "customer";
  const loggedIn = !!currentUser;
  workerGrid.innerHTML = list.map((w) => {
    const saved = favIds.has(Number(w.id));
    let actions = "";
    if (isCustomer) {
      actions = '<div class="card-actions">' +
        '<button class="btn" type="button" data-book="' + Number(w.id) + '" data-name="' + escapeHtml(w.name) + '" data-service="' + escapeHtml(w.service) + '" data-price="' + Number(w.price) + '">Book now</button>' +
        '<button class="btn btn-ghost" type="button" data-map="' + Number(w.id) + '">View on map</button></div>';
    } else if (!loggedIn) {
      actions = '<div class="card-actions"><a class="btn" href="login.html">Log in to book</a>' +
        '<button class="btn btn-ghost" type="button" data-map="' + Number(w.id) + '">View on map</button></div>';
    } else {
      actions = '<p class="role-note">You are logged in as ' + escapeHtml(currentUser.role) + ' — only customers can book. Log in as a customer to book this worker.</p>';
    }
    const heart = isCustomer
      ? '<button class="favorite' + (saved ? " saved" : "") + '" type="button" data-fav="' + Number(w.id) + '" aria-label="Save ' + escapeHtml(w.name) + '" aria-pressed="' + saved + '">' + (saved ? "♥" : "♡") + "</button>"
      : "";
    return '<article class="worker-card">' +
      '<div class="worker-photo" style="--photo-bg:' + escapeHtml(w.background || "#e7f0e5") + '">' +
      '<span aria-hidden="true">' + escapeHtml(w.emoji || "🧑‍🔧") + '</span>' +
      '<span class="verified">✓ Verified</span>' + heart + "</div>" +
      '<div class="worker-info"><div class="worker-topline"><div><h3 class="worker-name">' + escapeHtml(w.name) + '</h3><p class="worker-role">' + escapeHtml(w.service) + '</p></div>' +
      '<span class="rating">★ ' + Number(w.rating).toFixed(1) + " (" + (Number(w.reviews) || 0) + ")</span></div>" +
      '<div class="worker-meta"><span>⌖ ' + escapeHtml(w.area) + '</span><span>' + escapeHtml(formatDistance(w)) + "</span></div>" +
      '<div class="worker-bottom"><span class="price">₹' + Number(w.price) + ' <small>/ visit</small></span>' +
      '<a class="btn btn-soft btn-sm" href="tel:' + escapeHtml(w.phone) + '">Call</a></div>' +
      actions +
      "</div></article>";
  }).join("");
  resultsMessage.textContent = list.length + " worker" + (list.length === 1 ? "" : "s") + " found" + (favOnly ? " · favourites only" : "") + (userLocation ? " · nearest first" : "");
  emptyState.classList.toggle("hidden", list.length > 0);
  workerGrid.querySelectorAll("[data-fav]").forEach((btn) => btn.addEventListener("click", () => toggleFav(btn)));
  workerGrid.querySelectorAll("[data-book]").forEach((btn) => btn.addEventListener("click", () => openBook(btn)));
  workerGrid.querySelectorAll("[data-map]").forEach((btn) => btn.addEventListener("click", () => viewOnMap(Number(btn.dataset.map))));
  updateMapMarkers(list);
}

// ----- Map (Leaflet via CDN; graceful fallback when offline) -----
function initMap() {
  const el = document.getElementById("map");
  const fallback = document.getElementById("map-fallback");
  if (!el) return;
  if (typeof window.L === "undefined") {
    if (fallback) fallback.classList.remove("hidden");
    el.classList.add("hidden");
    return;
  }
  try {
    map = window.L.map("map").setView([28.55, 77.21], 12);
    window.L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(map);
    markersLayer = window.L.layerGroup().addTo(map);
  } catch (e) {
    console.error("Map failed to start:", e);
    if (fallback) fallback.classList.remove("hidden");
    el.classList.add("hidden");
  }
}
function updateMapMarkers(list) {
  if (!map || !markersLayer) return;
  markersLayer.clearLayers();
  markersById = {};
  list.forEach((w) => {
    if (w.lat == null || w.lng == null) return;
    const marker = window.L.marker([Number(w.lat), Number(w.lng)]).addTo(markersLayer);
    marker.bindPopup(
      "<b>" + escapeHtml(w.name) + "</b><br />" + escapeHtml(w.service) + " · " + escapeHtml(w.area) +
      "<br />₹" + Number(w.price) + " / visit · " + escapeHtml(formatDistance(w)) +
      '<br /><button type="button" class="btn btn-sm" data-book-popup="' + Number(w.id) + '" data-name="' + escapeHtml(w.name) + '" data-service="' + escapeHtml(w.service) + '" data-price="' + Number(w.price) + '" style="margin-top:8px">Book this worker</button>'
    );
    markersById[Number(w.id)] = marker;
  });
}
function viewOnMap(id) {
  const section = document.getElementById("map-section");
  if (section) section.scrollIntoView({ behavior: "smooth" });
  const marker = markersById[id];
  if (map && marker) {
    setTimeout(() => { map.setView(marker.getLatLng(), 14); marker.openPopup(); }, 400);
  } else if (!map) {
    showToast("The map needs internet to load. The worker list above still works.", "err");
  }
}
// Popup Book buttons are inside Leaflet's popup pane, so listen on the map element.
document.addEventListener("click", (e) => {
  const btn = e.target && e.target.closest ? e.target.closest("[data-book-popup]") : null;
  if (btn) openBook(btn);
});

// ----- Location -----
function setLocation(lat, lng, label) {
  userLocation = { lat: Number(lat), lng: Number(lng) };
  sortSelect.value = "distance";
  if (workersEyebrow) workersEyebrow.textContent = "People near you";
  if (clearLocationBtn) clearLocationBtn.classList.remove("hidden");
  if (locationStatus) locationStatus.textContent = label || ("Showing workers nearest to " + Number(lat).toFixed(3) + ", " + Number(lng).toFixed(3));
  if (map) {
    map.setView([Number(lat), Number(lng)], 13);
    if (userMarker) userMarker.remove();
    userMarker = window.L.marker([Number(lat), Number(lng)]).addTo(map).bindPopup("You are here").openPopup();
  }
  loadWorkers();
}
function clearLocation() {
  userLocation = null;
  sortSelect.value = "recommended";
  if (workersEyebrow) workersEyebrow.textContent = "Workers in Delhi";
  if (clearLocationBtn) clearLocationBtn.classList.add("hidden");
  if (locationStatus) locationStatus.textContent = "";
  if (map) {
    if (userMarker) { userMarker.remove(); userMarker = null; }
    map.setView([28.55, 77.21], 12);
  }
  loadWorkers();
}
if (useLocationBtn) useLocationBtn.addEventListener("click", () => {
  if (!navigator.geolocation) { showToast("Your browser does not support location. Type an area instead.", "err"); return; }
  useLocationBtn.disabled = true;
  useLocationBtn.textContent = "Finding your location…";
  if (locationStatus) locationStatus.textContent = "Asking your browser for your location…";
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      useLocationBtn.disabled = false; useLocationBtn.textContent = "📍 Use my location";
      setLocation(pos.coords.latitude, pos.coords.longitude, "Showing workers nearest to you.");
      showToast("Location found — workers are sorted nearest first.", "ok");
    },
    (err) => {
      useLocationBtn.disabled = false; useLocationBtn.textContent = "📍 Use my location";
      if (locationStatus) locationStatus.textContent = "";
      const why = err && err.code === 1 ? "Location permission was denied." : "Could not get your location.";
      showToast(why + " You can still type an area above.", "err");
    },
    { timeout: 10000 }
  );
});
if (clearLocationBtn) clearLocationBtn.addEventListener("click", clearLocation);
if (locationInput) locationInput.addEventListener("change", () => {
  const area = locationInput.value.trim();
  const hit = areas.find((a) => a.area.toLowerCase() === area.toLowerCase());
  if (hit && map) map.setView([hit.lat, hit.lng], 13);
  loadWorkers();
});

// ----- Favourites & booking -----
async function toggleFav(btn) {
  if (!currentUser) { window.location.href = "/login.html"; return; }
  if (currentUser.role !== "customer") { showToast("Only customers can save favourites. Log in as a customer.", "err"); return; }
  const id = Number(btn.dataset.fav);
  const saved = favIds.has(id);
  btn.disabled = true;
  try {
    const r = await fetch("/api/favorites/" + id, { method: saved ? "DELETE" : "POST" });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || "Could not update favourite.");
    if (saved) favIds.delete(id); else favIds.add(id);
    showToast(saved ? "Removed from favourites." : "Saved to favourites.", "ok");
    renderWorkers();
  } catch (e) { showToast(e.message, "err"); btn.disabled = false; }
}
function openBook(btn) {
  if (!currentUser) { window.location.href = "/login.html"; return; }
  if (currentUser.role !== "customer") { showToast("Only customers can book. Log in as a customer to book.", "err"); return; }
  bookingWorkerId = Number(btn.dataset.book || btn.dataset.bookPopup);
  bookTitle.textContent = "Book " + btn.dataset.name;
  bookLine.textContent = btn.dataset.service + " · ₹" + btn.dataset.price + " / visit";
  bookMsg.textContent = ""; bookMsg.className = "form-msg";
  bookDesc.value = "";
  bookDate.min = localDateString();
  bookDate.value = bookDate.min;
  bookModal.classList.remove("hidden");
  bookDate.focus();
}
function closeBook() { bookModal.classList.add("hidden"); bookingWorkerId = null; }
bookForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!bookingWorkerId) return;
  const date = bookDate.value, desc = bookDesc.value.trim();
  if (!date) { bookMsg.textContent = "Choose a date."; bookMsg.className = "form-msg error"; return; }
  if (date < localDateString()) { bookMsg.textContent = "Date cannot be in the past."; bookMsg.className = "form-msg error"; return; }
  if (desc.length < 5) { bookMsg.textContent = "Describe the job (at least 5 characters)."; bookMsg.className = "form-msg error"; return; }
  const submit = document.getElementById("book-submit"); submit.disabled = true; submit.textContent = "Sending…";
  try {
    const r = await fetch("/api/bookings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ workerId: bookingWorkerId, requestedDate: date, description: desc }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || "Booking failed.");
    showToast("Booking request sent!", "ok");
    closeBook();
    setTimeout(() => { window.location.href = "/account.html"; }, 700);
  } catch (err) { bookMsg.textContent = err.message; bookMsg.className = "form-msg error"; }
  finally { submit.disabled = false; submit.textContent = "Send booking request"; }
});
document.getElementById("book-cancel").addEventListener("click", closeBook);
bookModal.addEventListener("click", (e) => { if (e.target === bookModal) closeBook(); });

searchForm.addEventListener("submit", (e) => { e.preventDefault(); loadWorkers(); document.getElementById("workers").scrollIntoView({ behavior: "smooth" }); });
document.querySelectorAll(".category-card").forEach((b) => b.addEventListener("click", () => {
  activeCategory = b.dataset.category;
  document.querySelectorAll(".category-card").forEach((x) => x.classList.toggle("active", x === b));
  loadWorkers();
}));
document.querySelectorAll(".chip-btn").forEach((b) => b.addEventListener("click", () => {
  searchInput.value = b.dataset.query; loadWorkers();
  document.getElementById("workers").scrollIntoView({ behavior: "smooth" });
}));
sortSelect.addEventListener("change", loadWorkers);
minPriceInput.addEventListener("change", loadWorkers);
maxPriceInput.addEventListener("change", loadWorkers);
document.getElementById("clear-filters").addEventListener("click", () => {
  searchInput.value = ""; locationInput.value = ""; minPriceInput.value = ""; maxPriceInput.value = "";
  sortSelect.value = "recommended"; activeCategory = "All"; favOnly = false;
  clearLocation();
  favOnlyBtn.classList.remove("on"); favOnlyBtn.setAttribute("aria-pressed", "false");
  document.querySelectorAll(".category-card").forEach((x) => x.classList.toggle("active", x.dataset.category === "All"));
});
favOnlyBtn.addEventListener("click", () => {
  if (!currentUser) { window.location.href = "/login.html"; return; }
  if (currentUser.role !== "customer") { showToast("Favourites are for customers.", "err"); return; }
  favOnly = !favOnly;
  favOnlyBtn.classList.toggle("on", favOnly);
  favOnlyBtn.setAttribute("aria-pressed", String(favOnly));
  renderWorkers();
});
const yearEl = document.getElementById("year"); if (yearEl) yearEl.textContent = new Date().getFullYear();
(async function init() {
  initMap();
  await loadMe(); await loadFavs(); await loadAreas(); await loadStats(); await loadWorkers();
  if (sortSelect && !sortSelect.querySelector('option[value="distance"]')) {
    const o = document.createElement("option"); o.value = "distance"; o.textContent = "Nearest first";
    sortSelect.appendChild(o);
  }
})();
