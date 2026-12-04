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
const areaFilter = document.getElementById("area-filter");
const minRatingSelect = document.getElementById("min-rating");
const maxPriceRange = document.getElementById("max-price-range");
const maxPriceOutput = document.getElementById("max-price-output");
let profileWorker = null;
let reviewRating = 0;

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
    const opts = '<option value="">All areas</option>' + areas.map((a) => '<option value="' + escapeHtml(a.area) + '">' + escapeHtml(a.area) + "</option>").join("");
    if (locationInput && locationInput.tagName === "SELECT") locationInput.innerHTML = opts;
    if (areaFilter) areaFilter.innerHTML = opts;
    const areaEl = document.getElementById("hero-area-count");
    if (areaEl) animateCounter(areaEl, areas.length, 0, "");
  } catch (e) { /* area list is a nicety; the worker list still works without it */ }
}
function animateCounter(el, target, decimals, suffix) {
  const end = Number(target) || 0;
  const start = performance.now(), dur = 700;
  function tick(now) {
    const t = Math.min(1, (now - start) / dur);
    el.textContent = (end * (1 - Math.pow(1 - t, 3))).toFixed(decimals) + suffix;
    if (t < 1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}
function starRow(avg) {
  if (avg == null) return '<span class="stars" aria-label="No reviews yet">☆☆☆☆☆</span>';
  const full = Math.round(Number(avg));
  return '<span class="stars" aria-label="Rated ' + Number(avg).toFixed(1) + ' out of 5">' +
    "★".repeat(full) + "☆".repeat(5 - full) + "</span>";
}
function ratingText(w) {
  if (w.avg_rating == null) return "No reviews yet";
  return Number(w.avg_rating).toFixed(1) + " (" + (Number(w.review_count) || 0) + " review" + (Number(w.review_count) === 1 ? "" : "s") + ")";
}
function updateHeroStats() {
  const countEl = document.getElementById("hero-worker-count");
  const avgEl = document.getElementById("hero-avg-rating");
  if (!countEl || !avgEl) return;
  if (!allWorkersForStats.length) { countEl.textContent = "—"; avgEl.textContent = "—"; return; }
  animateCounter(countEl, allWorkersForStats.length, 0, "");
  const rated = allWorkersForStats.filter((w) => w.avg_rating != null);
  if (!rated.length) { avgEl.textContent = "—"; return; }
  const totalReviews = rated.reduce((sum, w) => sum + (Number(w.review_count) || 0), 0);
  const avg = totalReviews
    ? rated.reduce((sum, w) => sum + Number(w.avg_rating) * (Number(w.review_count) || 0), 0) / totalReviews
    : rated.reduce((sum, w) => sum + Number(w.avg_rating), 0) / rated.length;
  animateCounter(avgEl, avg, 1, " ★");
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
  const area = (areaFilter && areaFilter.value) || locationInput.value.trim(); if (area) p.set("area", area);
  if (activeCategory !== "All") p.set("service", activeCategory);
  if (sortSelect.value) p.set("sort", sortSelect.value);
  if (minPriceInput.value) p.set("minPrice", minPriceInput.value);
  if (maxPriceInput.value) p.set("maxPrice", maxPriceInput.value);
  else if (maxPriceRange && Number(maxPriceRange.value) < 1000) p.set("maxPrice", maxPriceRange.value);
  if (minRatingSelect && minRatingSelect.value) p.set("minRating", minRatingSelect.value);
  if (userLocation) { p.set("lat", String(userLocation.lat)); p.set("lng", String(userLocation.lng)); }
  return p.toString();
}
async function loadWorkers() {
  resultsMessage.textContent = "Loading workers…";
  workerGrid.innerHTML = Array.from({ length: 6 }, () =>
    '<article class="worker-card skeleton-card" aria-hidden="true"><div class="skeleton skeleton-photo"></div>' +
    '<div class="worker-info"><div class="skeleton skeleton-line wide"></div><div class="skeleton skeleton-line"></div>' +
    '<div class="skeleton skeleton-line narrow"></div></div></article>').join("");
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
    const profileBtn = '<button class="btn btn-ghost" type="button" data-profile="' + Number(w.id) + '">View profile</button>';
    let actions = "";
    if (isCustomer) {
      actions = '<div class="card-actions">' +
        '<button class="btn" type="button" data-book="' + Number(w.id) + '" data-name="' + escapeHtml(w.name) + '" data-service="' + escapeHtml(w.service) + '" data-price="' + Number(w.price) + '">Book now</button>' +
        profileBtn + '</div><div class="card-actions">' +
        '<button class="btn btn-ghost" type="button" data-map="' + Number(w.id) + '">View on map</button></div>';
    } else if (!loggedIn) {
      actions = '<div class="card-actions"><a class="btn" href="login.html">Log in to book</a>' + profileBtn + '</div>' +
        '<div class="card-actions"><button class="btn btn-ghost" type="button" data-map="' + Number(w.id) + '">View on map</button></div>';
    } else {
      actions = '<p class="role-note">You are logged in as ' + escapeHtml(currentUser.role) + ' — only customers can book. Log in as a customer to book this worker.</p>' +
        '<div class="card-actions">' + profileBtn +
        '<button class="btn btn-ghost" type="button" data-map="' + Number(w.id) + '">View on map</button></div>';
    }
    const heart = isCustomer
      ? '<button class="favorite' + (saved ? " saved" : "") + '" type="button" data-fav="' + Number(w.id) + '" aria-label="Save ' + escapeHtml(w.name) + '" aria-pressed="' + saved + '">' + (saved ? "♥" : "♡") + "</button>"
      : "";
    const initials = escapeHtml(String(w.name || "?").split(" ").map((x) => x[0]).slice(0, 2).join("").toUpperCase());
    return '<article class="worker-card">' +
      '<div class="worker-photo" style="--photo-bg:' + escapeHtml(w.background || "#e7f0e5") + '">' +
      '<button class="worker-photo-btn" type="button" data-profile="' + Number(w.id) + '" aria-label="View profile of ' + escapeHtml(w.name) + '">' +
      '<span class="worker-avatar" aria-hidden="true">' + initials + '</span></button>' +
      '<span class="verified">✓ Verified</span>' + heart + "</div>" +
      '<div class="worker-info"><div class="worker-topline"><div>' +
      '<h3 class="worker-name"><button class="worker-name-btn" type="button" data-profile="' + Number(w.id) + '">' + escapeHtml(w.name) + "</button></h3>" +
      '<p class="worker-role">' + escapeHtml(w.service) + (w.experience_years ? " · " + Number(w.experience_years) + " yrs experience" : "") + "</p></div>" +
      '<span class="rating">' + starRow(w.avg_rating) + "<br />" + escapeHtml(ratingText(w)) + "</span></div>" +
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
  workerGrid.querySelectorAll("[data-profile]").forEach((btn) => btn.addEventListener("click", () => openProfile(Number(btn.dataset.profile))));
  updateMapMarkers(list);
}

// ----- Worker profile + reviews (v5) -----
async function openProfile(id) {
  const modal = document.getElementById("profile-modal");
  const content = document.getElementById("profile-content");
  if (!modal || !content) return;
  modal.classList.remove("hidden");
  content.innerHTML = "<p>Loading profile…</p>";
  try {
    const loc = userLocation ? "?lat=" + userLocation.lat + "&lng=" + userLocation.lng : "";
    const [wr, rr] = await Promise.all([fetch("/api/workers/" + id + loc), fetch("/api/workers/" + id + "/reviews")]);
    if (!wr.ok) throw new Error("Worker not found.");
    const w = await wr.json();
    const rev = rr.ok ? await rr.json() : { reviews: [], avg_rating: w.avg_rating, review_count: w.review_count };
    profileWorker = w;
    renderProfile(w, rev);
  } catch (e) {
    content.innerHTML = '<p class="form-msg error">' + escapeHtml(e.message) + "</p>";
  }
}
function renderProfile(w, rev) {
  const content = document.getElementById("profile-content");
  const isCustomer = currentUser && currentUser.role === "customer";
  const saved = favIds.has(Number(w.id));
  const initials = escapeHtml(String(w.name || "?").split(" ").map((x) => x[0]).slice(0, 2).join("").toUpperCase());
  const desc = w.description || (w.service + " in " + w.area + ". Book a visit to discuss your job.");
  const reviewsHtml = (rev.reviews && rev.reviews.length)
    ? rev.reviews.map((r) =>
        '<article class="review-item"><div class="review-head"><b>' + escapeHtml(r.reviewer_name || "Customer") + "</b>" +
        starRow(r.rating) + '<span class="review-date">' + escapeHtml(String(r.created_at || "").slice(0, 10)) + "</span></div>" +
        (r.comment ? "<p>" + escapeHtml(r.comment) + "</p>" : "") + "</article>").join("")
    : '<p class="empty-state">No reviews yet. Be the first to review this worker.</p>';
  const reviewForm = isCustomer
    ? '<form id="review-form" class="review-form"><h4>Write a review</h4>' +
      '<div class="star-picker" role="radiogroup" aria-label="Choose your rating">' +
      [1, 2, 3, 4, 5].map((n) => '<button type="button" class="star-btn" data-star="' + n + '" role="radio" aria-checked="false" aria-label="' + n + ' star' + (n > 1 ? "s" : "") + '">☆</button>').join("") +
      "</div>" +
      '<div class="field"><label for="review-comment">Your review (optional, max 500 characters)</label>' +
      '<textarea id="review-comment" rows="3" maxlength="500" placeholder="How was the work?"></textarea></div>' +
      '<p class="form-msg" id="review-msg" aria-live="polite"></p>' +
      '<button class="btn" type="submit" id="review-submit">Submit review</button></form>'
    : '<p class="role-note">' + (currentUser ? "Only customers can write reviews." : '<a class="link" href="login.html">Log in as a customer</a> to write a review.') + "</p>";
  content.innerHTML =
    '<div class="profile-head"><span class="worker-avatar profile-avatar" style="--photo-bg:' + escapeHtml(w.background || "#e7f0e5") + '" aria-hidden="true">' + initials + "</span>" +
    '<div><h3 id="profile-name">' + escapeHtml(w.name) + '</h3><p class="worker-role">' + escapeHtml(w.service) + " · " + escapeHtml(w.area) + "</p>" +
    '<p class="rating">' + starRow(w.avg_rating) + " " + escapeHtml(ratingText(w)) + "</p></div></div>" +
    '<dl class="profile-facts">' +
    "<div><dt>Price</dt><dd>₹" + Number(w.price) + " / visit</dd></div>" +
    "<div><dt>Experience</dt><dd>" + (w.experience_years ? Number(w.experience_years) + " years" : "Not listed") + "</dd></div>" +
    "<div><dt>Distance</dt><dd>" + escapeHtml(formatDistance(w)) + "</dd></div>" +
    '<div><dt>Phone (demo)</dt><dd><a class="link" href="tel:' + escapeHtml(w.phone) + '">' + escapeHtml(w.phone) + "</a></dd></div></dl>" +
    "<p>" + escapeHtml(desc) + "</p>" +
    '<div class="card-actions">' +
    (isCustomer
      ? '<button class="btn" type="button" id="profile-book">Book now</button>' +
        '<button class="btn btn-ghost" type="button" id="profile-fav" aria-pressed="' + saved + '">' + (saved ? "♥ Saved" : "♡ Save favourite") + "</button>"
      : currentUser ? "" : '<a class="btn" href="login.html">Log in to book</a>') +
    '<button class="btn btn-ghost" type="button" id="profile-map">View on map</button></div>' +
    "<h4>Reviews</h4>" + reviewsHtml + reviewForm;
  const bookBtn = document.getElementById("profile-book");
  if (bookBtn) bookBtn.addEventListener("click", () => {
    closeProfile();
    openBook({ dataset: { book: String(w.id), name: w.name, service: w.service, price: String(w.price) } });
  });
  const favBtn = document.getElementById("profile-fav");
  if (favBtn) favBtn.addEventListener("click", async () => {
    favBtn.disabled = true;
    await toggleFav({ dataset: { fav: String(w.id) }, disabled: false });
    openProfile(w.id);
  });
  const mapBtn = document.getElementById("profile-map");
  if (mapBtn) mapBtn.addEventListener("click", () => { closeProfile(); viewOnMap(Number(w.id)); });
  reviewRating = 0;
  content.querySelectorAll(".star-btn").forEach((btn) => btn.addEventListener("click", () => {
    reviewRating = Number(btn.dataset.star);
    content.querySelectorAll(".star-btn").forEach((b) => {
      const on = Number(b.dataset.star) <= reviewRating;
      b.textContent = on ? "★" : "☆";
      b.classList.toggle("on", on);
      b.setAttribute("aria-checked", String(Number(b.dataset.star) === reviewRating));
    });
  }));
  const form = document.getElementById("review-form");
  if (form) form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const msg = document.getElementById("review-msg");
    if (!reviewRating) { msg.textContent = "Choose a star rating first."; msg.className = "form-msg error"; return; }
    const submit = document.getElementById("review-submit");
    submit.disabled = true; submit.textContent = "Saving…";
    try {
      const r = await fetch("/api/workers/" + w.id + "/reviews", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating: reviewRating, comment: document.getElementById("review-comment").value.trim() })
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "Could not save review.");
      showToast("Review saved. Thank you!", "ok");
      await loadStats(); await loadWorkers();
      openProfile(w.id);
    } catch (err) {
      msg.textContent = err.message; msg.className = "form-msg error";
      submit.disabled = false; submit.textContent = "Submit review";
    }
  });
}
function closeProfile() {
  const modal = document.getElementById("profile-modal");
  if (modal) modal.classList.add("hidden");
  profileWorker = null;
}
document.getElementById("profile-close").addEventListener("click", closeProfile);
document.getElementById("profile-modal").addEventListener("click", (e) => { if (e.target === e.currentTarget) closeProfile(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { closeProfile(); closeBook(); } });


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
  if (areaFilter) areaFilter.value = area;
  const hit = areas.find((a) => a.area.toLowerCase() === area.toLowerCase());
  if (hit && map) map.setView([hit.lat, hit.lng], 13);
  loadWorkers();
});
if (areaFilter) areaFilter.addEventListener("change", () => {
  if (locationInput) locationInput.value = areaFilter.value;
  const hit = areas.find((a) => a.area === areaFilter.value);
  if (hit && map) map.setView([hit.lat, hit.lng], 13);
  loadWorkers();
});
if (minRatingSelect) minRatingSelect.addEventListener("change", loadWorkers);
if (maxPriceRange) maxPriceRange.addEventListener("input", () => {
  if (maxPriceOutput) maxPriceOutput.textContent = Number(maxPriceRange.value) >= 1000 ? "Any" : "₹" + maxPriceRange.value;
});
if (maxPriceRange) maxPriceRange.addEventListener("change", loadWorkers);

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
let searchTimer = null;
searchInput.addEventListener("input", () => { clearTimeout(searchTimer); searchTimer = setTimeout(loadWorkers, 350); });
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
  if (areaFilter) areaFilter.value = "";
  if (minRatingSelect) minRatingSelect.value = "";
  if (maxPriceRange) maxPriceRange.value = "1000";
  if (maxPriceOutput) maxPriceOutput.textContent = "Any";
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
