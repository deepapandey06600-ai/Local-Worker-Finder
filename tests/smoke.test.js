const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");

test("package.json: main is backend/server.js, start + test scripts exist, version 5", () => {
  const pkg = JSON.parse(read("package.json"));
  assert.equal(pkg.main, "backend/server.js");
  assert.equal(pkg.scripts.start, "node backend/server.js");
  assert.match(pkg.scripts.test, /node --test/);
  assert.equal(pkg.version, "5.0.0");
  assert.ok(pkg.engines && pkg.engines.node, "package.json must declare engines.node");
});

test("all pages and scripts exist", () => {
  for (const f of ["index.html", "login.html", "register.html", "account.html", "admin.html",
    "script.js", "login.js", "register.js", "account.js", "admin.js", "header.js", "theme.js", "style.css",
    "backend/server.js", "README.md", "DEPLOY.md", "render.yaml", "Procfile", ".node-version", ".env.example", ".gitignore", "run.sh"]) {
    assert.ok(fs.existsSync(path.join(root, f)), f + " missing");
  }
});

test("server exposes the required API routes", () => {
  const s = read("backend/server.js");
  for (const r of ["/api/health", "/api/areas", "/api/workers/:id", "/api/favorites/details", "/api/worker/profile",
    "/api/admin/stats", "/api/admin/workers", "/api/admin/users", "/api/admin/bookings",
    "app.patch", "/api/bookings/:id", "app.delete", "/api/admin/workers/:id", "admin@localworker.in",
    "customer@demo.in", "worker@demo.in", "Demo Electrician", "AC Technician", "Gardener"]) {
    assert.ok(s.includes(r), "server.js missing: " + r);
  }
  // 8 sample workers: original 6 names + 2 new services present
  for (const n of ["Ravi Kumar", "Anita Sharma", "Mohammed Ali", "Suresh Patel", "Priya Das", "Imran Khan", "Rajesh Verma", "Sunita Yadav"]) {
    assert.ok(s.includes(n), "missing sample worker: " + n);
  }
});

test("server has lat/lng, Haversine distance and sort=distance", () => {
  const s = read("backend/server.js");
  for (const r of ["lat", "lng", "haversineKm", "distance_km", 'sort === "distance"', "distance", "/api/areas",
    "AREAS", "SERVICES", "DELETE FROM bookings WHERE worker_id"]) {
    assert.ok(s.includes(r), "server.js missing location feature: " + r);
  }
  // Known Delhi area coordinates are seeded.
  for (const c of ["28.559", "28.567", "28.568", "28.549", "28.524", "28.535", "77.209", "77.243", "77.222", "77.203", "77.206", "77.211"]) {
    assert.ok(s.includes(c), "server.js missing coordinate: " + c);
  }
  // Service is validated against the known list on register.
  assert.ok(s.includes('SERVICES.includes'), "server.js does not validate service against the known list");
});

test("no dead mailto: links; no external CDN except Leaflet on the home page", () => {
  for (const f of ["index.html", "login.html", "register.html", "account.html", "admin.html"]) {
    const html = read(f);
    assert.ok(!html.includes("mailto:"), f + " still has a mailto: link");
    assert.ok(!html.includes("href=\"#\"") && !html.includes('href="#"'), f + " has a dead # link");
  }
  // Auth / dashboard pages must have no CDN at all.
  for (const f of ["login.html", "register.html", "account.html", "admin.html"]) {
    assert.ok(!/https?:\/\/(fonts|cdn|unpkg|cdnjs)/.test(read(f)), f + " uses an external CDN");
  }
  // The home page may use Leaflet (the one CDN the map needs) and nothing else.
  const home = read("index.html");
  assert.ok(home.includes("leaflet@1.9.4"), "home page must load Leaflet 1.9.4 for the map");
  assert.ok(!/fonts\.googleapis/.test(home), "home page must not load web fonts");
  assert.ok(read("style.css").includes("#0F766E"), "premium emerald colour missing");
});

test("home page has map, location controls and live (not hardcoded) hero stats", () => {
  const html = read("index.html");
  assert.ok(html.includes('id="map"'), "home page has no #map container");
  assert.ok(html.includes("map-fallback"), "home page has no map fallback message");
  assert.ok(html.includes("Use my location"), "home page has no Use my location button");
  assert.ok(html.includes("Clear location"), "home page has no Clear location button");
  assert.ok(html.includes('id="area-list"'), "home page has no area datalist");
  assert.ok(html.includes('id="hero-worker-count"'), "hero worker count is not a live element");
  assert.ok(html.includes('id="hero-avg-rating"'), "hero average rating is not a live element");
  assert.ok(!html.includes("<b>8</b>"), "hero still hardcodes 8 workers");
  assert.ok(!html.includes("4.8 ★</b>"), "hero still hardcodes a 4.8 average rating");
  assert.ok(html.includes("Workers in Delhi"), "workers heading must say Workers in Delhi by default");
  assert.ok(html.includes("All workers"), "workers list heading must say All workers");
  assert.ok(!html.includes("Local favourites"), "misleading 'Local favourites' heading is still present");
  assert.ok(html.includes("Demo data"), "home page must label the sample workers as demo data");
});

test("login page has no dead Back-to-home loop and no site header script", () => {
  const html = read("login.html");
  assert.ok(!html.includes("Back to home"), "login still links Back to home (dead loop: index requires login)");
  assert.ok(!html.includes("header.js"), "login must not load header.js (auth pages have no site header)");
  assert.ok(!html.includes('href="index.html"'), "login brand logo must not link to index (dead loop for logged-out users)");
  // "Welcome back" must appear only once (brand heading), not twice.
  assert.equal((html.match(/Welcome back/g) || []).length, 1, "login says Welcome back twice");
  assert.ok(html.includes("Log in to your account"), "login card heading missing");
  const reg = read("register.html");
  assert.ok(!reg.includes("header.js"), "register must not load header.js (auth pages have no site header)");
  assert.ok(!reg.includes('href="index.html"'), "register brand logo must not link to index");
});

test("account page wording has no layout-direction mistake", () => {
  const html = read("account.html");
  assert.ok(!html.includes("on the left"), "account pending panel still says 'on the left'");
  assert.ok(html.includes("You can still edit your profile"), "account pending panel rewording missing");
  assert.ok(html.includes('id="book-modal"'), "account page has no booking modal for favourites");
});

test("favourites and booking are wired to the real API in script.js", () => {
  const js = read("script.js");
  assert.ok(js.includes("/api/favorites/"), "favourites API not wired");
  assert.ok(js.includes("/api/bookings"), "booking API not wired");
  assert.ok(js.includes("fav-only") || js.includes("favOnly"), "favourites-only filter missing");
  assert.ok(!js.includes('(canFav ? "" : "")'), "dead (canFav ? \"\" : \"\") code still present");
  assert.ok(!js.includes("toISOString().slice(0, 10)"), "booking date still uses UTC toISOString (wrong in IST)");
  assert.ok(js.includes("localDateString"), "local-date helper missing from script.js");
  assert.ok(js.includes("geolocation"), "Use my location (geolocation) missing from script.js");
  assert.ok(js.includes("/api/areas"), "area list is not loaded from /api/areas");
  assert.ok(js.includes("hero-worker-count") && js.includes("hero-avg-rating"), "hero stats are not computed live in script.js");
  assert.ok(js.includes("View on map"), "worker cards have no View on map button");
  assert.ok(js.includes("Log in to book"), "logged-out users have no Log in to book button");
  assert.ok(js.includes("leaflet") || js.includes("window.L"), "map code missing from script.js");
});

test("admin delete removes bookings too, and account book flow exists", () => {
  assert.ok(read("admin.html").includes("favourites and its bookings"), "admin page must document that delete removes bookings");
  const js = read("account.js");
  assert.ok(js.includes("data-book-fav") || js.includes("book-fav"), "account favourites have no real Book button");
  assert.ok(js.includes("localDateString"), "account booking still uses UTC dates or has no local-date helper");
  assert.ok(js.includes("Book again"), "account bookings have no Book again button (v5)");
  assert.ok(js.includes("bookingTimeline"), "account bookings have no status timeline (v5)");
});

test("node_modules / workers.db are git-ignored, not part of the shipped source", () => {
  const gi = read(".gitignore");
  assert.ok(gi.includes("node_modules/"), ".gitignore must exclude node_modules");
  assert.ok(gi.includes("workers.db"), ".gitignore must exclude workers.db");
  assert.ok(gi.includes(".env"), ".gitignore must exclude .env");
});

test("v4 production-ready for free Render hosting", () => {
  // Deployment files exist.
  for (const f of ["render.yaml", "Procfile", ".node-version", "DEPLOY.md"]) {
    assert.ok(fs.existsSync(path.join(root, f)), f + " missing");
  }
  assert.equal(read(".node-version").trim(), "22", ".node-version must be 22 (Node 20 segfaulted on Render)");
  assert.ok(read("Procfile").includes("npm start"), "Procfile must start with npm start");
  const yaml = read("render.yaml");
  assert.ok(yaml.includes("plan: free"), "render.yaml must use the free plan");
  assert.ok(yaml.includes("healthCheckPath: /api/health"), "render.yaml must use /api/health");
  assert.ok(yaml.includes("SESSION_SECRET") && yaml.includes("generateValue: true"), "render.yaml must auto-generate SESSION_SECRET");
  assert.ok(yaml.includes("region: singapore"), "render.yaml must use the Singapore region");
  assert.ok(read("DEPLOY.md").includes("spins down") || read("DEPLOY.md").includes("sleeps"), "DEPLOY.md must document the free-tier sleep limit");
  assert.ok(read("DEPLOY.md").includes("wiped"), "DEPLOY.md must document that SQLite data is wiped on redeploy");
  // Server production fixes.
  const s = read("backend/server.js");
  assert.ok(s.includes("trust proxy"), "server.js must set trust proxy");
  assert.ok(s.includes("secure: isProduction") || s.includes("secure: process.env.NODE_ENV"), "server.js must make the session cookie Secure only in production");
  assert.ok(s.includes("NODE_ENV") && s.includes("production"), "server.js must check NODE_ENV=production");
  assert.ok(s.includes("0.0.0.0"), "server.js must bind to 0.0.0.0");
  assert.ok(s.includes("X-Content-Type-Options"), "server.js must set security headers");
  assert.ok(s.includes("X-Frame-Options"), "server.js must set X-Frame-Options");
  assert.ok(read("index.html").includes("v5.0.0"), "home footer must show v5.0.0");
  assert.ok(read("README.md").includes("DEPLOY.md"), "README must link to DEPLOY.md");
});

test("v5 reviews, profile, filters, dark mode", () => {
  const srv = read("backend/server.js");
  for (const r of ["/api/workers/:id/reviews", "CREATE TABLE IF NOT EXISTS reviews",
    "avg_rating", "review_count", "minRating", "price-asc", "price-desc",
    "experience_years", "updated_at"]) {
    assert.ok(srv.includes(r), "server.js missing v5 feature: " + r);
  }
  const home = read("index.html");
  for (const r of ['id="profile-modal"', 'id="area-filter"', 'id="min-rating"',
    'id="max-price-range"', 'id="hero-area-count"', "theme-toggle", "theme.js",
    "price-asc", "price-desc", "<svg"]) {
    assert.ok(home.includes(r), "index.html missing v5 UI: " + r);
  }
  const js = read("script.js");
  for (const r of ["openProfile", "/reviews", "star-picker", "data-profile",
    "skeleton", "animateCounter", "minRating", "max-price-range"]) {
    assert.ok(js.includes(r), "script.js missing v5 feature: " + r);
  }
  for (const f of ["index.html", "login.html", "register.html", "account.html", "admin.html"]) {
    const html = read(f);
    assert.ok(html.includes("theme-toggle"), f + " has no dark mode toggle");
    assert.ok(html.includes("theme.js"), f + " does not load theme.js");
    assert.ok(html.includes("lwf-theme"), f + " does not apply the saved theme before paint");
  }
  const theme = read("theme.js");
  assert.ok(theme.includes("localStorage"), "theme.js must persist the theme");
  assert.ok(theme.includes("prefers-color-scheme"), "theme.js must respect prefers-color-scheme");
  const css = read("style.css");
  assert.ok(css.includes('[data-theme="dark"]'), "style.css has no dark mode rules");
  assert.ok(css.includes(".skeleton"), "style.css has no skeleton loading");
  assert.ok(css.includes(".timeline"), "style.css has no booking timeline");
  assert.ok(read("README.md").includes("What's new in v5"), "README must document v5");
  assert.ok(read("DEPLOY.md").includes("NODE_VERSION=22"), "DEPLOY.md must note NODE_VERSION=22");
});
