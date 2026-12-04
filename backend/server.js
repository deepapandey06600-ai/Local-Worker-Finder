const express = require("express");
const session = require("express-session");
const bcrypt = require("bcryptjs");
const Database = require("better-sqlite3");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const isProduction = process.env.NODE_ENV === "production";
const SESSION_SECRET = process.env.SESSION_SECRET || "local-demo-change-this-secret";
if (isProduction && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET === "local-demo-change-this-secret")) {
  console.warn("WARNING: SESSION_SECRET is not set (or is still the demo value) in production. Set a long random SESSION_SECRET in your hosting dashboard — Render generates one automatically from render.yaml.");
}

// Trust the hosting proxy (Render) so secure cookies and client IPs work correctly.
app.set("trust proxy", 1);

// Tiny security headers (no new dependency). They do not block Leaflet / OpenStreetMap tiles.
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "no-referrer-when-downgrade");
  next();
});
const projectFolder = path.join(__dirname, "..");
const db = new Database(path.join(projectFolder, "workers.db"));

// Known Delhi areas with area-level coordinates (approximations, not home addresses).
const AREAS = [
  { area: "Green Park", lat: 28.559, lng: 77.209 },
  { area: "Lajpat Nagar", lat: 28.567, lng: 77.243 },
  { area: "South Extension", lat: 28.568, lng: 77.222 },
  { area: "Hauz Khas", lat: 28.549, lng: 77.203 },
  { area: "Saket", lat: 28.524, lng: 77.206 },
  { area: "Malviya Nagar", lat: 28.535, lng: 77.211 }
];
const SERVICES = ["Plumber", "Electrician", "Cleaner", "Carpenter", "Painter", "AC Technician", "Gardener"];
const DELHI_CENTRE = { lat: 28.55, lng: 77.21 };
function areaCoords(area) {
  const hit = AREAS.find((a) => a.area === String(area || "").trim());
  return hit ? { lat: hit.lat, lng: hit.lng } : { ...DELHI_CENTRE };
}
// Haversine distance in km between two lat/lng points.
function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}
function withDistance(rows, lat, lng) {
  return rows.map((w) => ({
    ...w,
    distance_km: w.lat != null && w.lng != null ? haversineKm(lat, lng, w.lat, w.lng) : null
  }));
}

app.use(express.json());
app.use(
  session({
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: "lax", secure: isProduction, maxAge: 1000 * 60 * 60 * 8 }
  })
);

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('customer', 'worker', 'admin')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS workers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    service TEXT NOT NULL,
    area TEXT NOT NULL,
    phone TEXT NOT NULL,
    price INTEGER NOT NULL,
    rating REAL NOT NULL DEFAULT 5,
    reviews INTEGER NOT NULL DEFAULT 0,
    emoji TEXT NOT NULL DEFAULT '🧑‍🔧',
    distance TEXT NOT NULL DEFAULT 'Nearby',
    background TEXT NOT NULL DEFAULT '#e7f0e5',
    status TEXT NOT NULL DEFAULT 'approved',
    user_id INTEGER
  );
  CREATE TABLE IF NOT EXISTS favorites (
    user_id INTEGER NOT NULL,
    worker_id INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, worker_id),
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (worker_id) REFERENCES workers(id)
  );
  CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    worker_id INTEGER NOT NULL,
    customer_id INTEGER,
    reviewer_name TEXT NOT NULL DEFAULT 'Customer',
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (worker_id) REFERENCES workers(id),
    FOREIGN KEY (customer_id) REFERENCES users(id)
  );
  CREATE UNIQUE INDEX IF NOT EXISTS reviews_one_per_customer
    ON reviews(worker_id, customer_id) WHERE customer_id IS NOT NULL;
  CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER NOT NULL,
    worker_id INTEGER NOT NULL,
    requested_date TEXT NOT NULL,
    description TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'requested',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (customer_id) REFERENCES users(id),
    FOREIGN KEY (worker_id) REFERENCES workers(id)
  );
`);

// Backfill columns on older DBs.
const workerColumns = db.prepare("PRAGMA table_info(workers)").all().map((c) => c.name);
if (!workerColumns.includes("status")) db.exec("ALTER TABLE workers ADD COLUMN status TEXT NOT NULL DEFAULT 'approved'");
if (!workerColumns.includes("user_id")) db.exec("ALTER TABLE workers ADD COLUMN user_id INTEGER");
if (!workerColumns.includes("lat")) db.exec("ALTER TABLE workers ADD COLUMN lat REAL");
if (!workerColumns.includes("lng")) db.exec("ALTER TABLE workers ADD COLUMN lng REAL");
if (!workerColumns.includes("experience_years")) db.exec("ALTER TABLE workers ADD COLUMN experience_years INTEGER");
if (!workerColumns.includes("description")) db.exec("ALTER TABLE workers ADD COLUMN description TEXT NOT NULL DEFAULT ''");
const bookingColumns = db.prepare("PRAGMA table_info(bookings)").all().map((c) => c.name);
if (!bookingColumns.includes("updated_at")) db.exec("ALTER TABLE bookings ADD COLUMN updated_at TEXT");
// Backfill coordinates for workers created before lat/lng existed.
for (const row of db.prepare("SELECT id, area FROM workers WHERE lat IS NULL OR lng IS NULL").all()) {
  const c = areaCoords(row.area);
  db.prepare("UPDATE workers SET lat = ?, lng = ? WHERE id = ?").run(c.lat, c.lng, row.id);
}

// --- Seed 8 sample workers (original 6 + 2 new) ---
const workerCount = db.prepare("SELECT COUNT(*) AS count FROM workers").get();
if (workerCount.count === 0) {
  const addWorker = db.prepare(`INSERT INTO workers (name, service, area, phone, price, rating, reviews, emoji, distance, background, status, lat, lng)
    VALUES (@name, @service, @area, @phone, @price, @rating, @reviews, @emoji, @distance, @background, 'approved', @lat, @lng)`);
  const sampleWorkers = [
    { name: "Ravi Kumar", service: "Plumber", area: "Green Park", phone: "+911234567890", price: 350, rating: 4.9, reviews: 124, emoji: "👨🏽‍🔧", distance: "1.2 km away", background: "#dbeafe", lat: 28.559, lng: 77.209 },
    { name: "Anita Sharma", service: "Electrician", area: "Lajpat Nagar", phone: "+911234567891", price: 450, rating: 4.8, reviews: 98, emoji: "👩🏻‍🔧", distance: "2.4 km away", background: "#fef3c7", lat: 28.567, lng: 77.243 },
    { name: "Mohammed Ali", service: "Cleaner", area: "South Extension", phone: "+911234567892", price: 300, rating: 5.0, reviews: 76, emoji: "🧹", distance: "3.1 km away", background: "#dcfce7", lat: 28.568, lng: 77.222 },
    { name: "Suresh Patel", service: "Carpenter", area: "Hauz Khas", phone: "+911234567893", price: 500, rating: 4.7, reviews: 63, emoji: "🪚", distance: "3.8 km away", background: "#ffedd5", lat: 28.549, lng: 77.203 },
    { name: "Priya Das", service: "Painter", area: "Saket", phone: "+911234567894", price: 400, rating: 4.9, reviews: 54, emoji: "🖌️", distance: "4.2 km away", background: "#ede9fe", lat: 28.524, lng: 77.206 },
    { name: "Imran Khan", service: "Plumber", area: "Malviya Nagar", phone: "+911234567895", price: 320, rating: 4.6, reviews: 41, emoji: "👨🏽‍🔧", distance: "5 km away", background: "#cffafe", lat: 28.535, lng: 77.211 },
    { name: "Rajesh Verma", service: "AC Technician", area: "Saket", phone: "+911234567896", price: 550, rating: 4.8, reviews: 47, emoji: "❄️", distance: "2.9 km away", background: "#e0f2fe", lat: 28.524, lng: 77.206 },
    { name: "Sunita Yadav", service: "Gardener", area: "Green Park", phone: "+911234567897", price: 280, rating: 4.9, reviews: 39, emoji: "🌿", distance: "1.8 km away", background: "#dcfce7", lat: 28.559, lng: 77.209 }
  ];
  db.transaction((items) => { for (const w of items) addWorker.run(w); })(sampleWorkers);
}

// Demo profile details + demo reviews, seeded after demo accounts so the
// Demo Electrician profile exists too. Labelled demo data in README.
function seedDemoProfilesAndReviews() {
const DEMO_PROFILES = {
  "Ravi Kumar": [9, "Leak repairs, tap and pipe fitting, bathroom plumbing and water-motor issues."],
  "Anita Sharma": [8, "Home wiring, switchboards, fans, lights and fault finding done safely."],
  "Mohammed Ali": [6, "Deep home cleaning, kitchen and bathroom cleaning, and move-in cleaning."],
  "Suresh Patel": [12, "Furniture repair, doors, wardrobes and custom woodwork."],
  "Priya Das": [7, "Interior painting, wall putty, texture finishes and colour advice."],
  "Imran Khan": [5, "General plumbing, blockages, fittings and emergency leak repair."],
  "Rajesh Verma": [10, "AC service, gas refill, installation and cooling problems."],
  "Sunita Yadav": [6, "Garden care, pruning, planting and balcony garden setup."],
  "Demo Electrician": [8, "Demo profile: home electrical repair, wiring and installations in Saket."]
};
for (const [name, [years, desc]] of Object.entries(DEMO_PROFILES)) {
  db.prepare("UPDATE workers SET experience_years = COALESCE(experience_years, ?), description = CASE WHEN description = '' THEN ? ELSE description END WHERE name = ?")
    .run(years, desc, name);
}
// Seed demo reviews once, so card ratings are real averages from the reviews table.
// These are demo reviews (customer_id NULL, reviewer names marked demo) — see README.
if (db.prepare("SELECT COUNT(*) AS c FROM reviews").get().c === 0) {
  const demoReviews = {
    "Ravi Kumar": [[5, "Fixed our kitchen leak the same day. Very neat work."], [5, "Honest price and quick service."], [4, "Good work, arrived a little late."]],
    "Anita Sharma": [[5, "Sorted a wiring fault safely and explained everything."], [5, "Very professional."], [4, "Good service, fair price."]],
    "Mohammed Ali": [[5, "Home was spotless after the deep clean."], [5, "Polite and thorough."]],
    "Suresh Patel": [[5, "Wardrobe repair looks as good as new."], [4, "Skilled carpenter, took a bit longer than quoted."]],
    "Priya Das": [[5, "Beautiful painting, clean edges."], [5, "Helped us choose colours."]],
    "Imran Khan": [[4, "Fixed the blockage quickly."], [5, "Reasonable price, good work."]],
    "Rajesh Verma": [[5, "AC cooling like new after service."], [4, "Good service, clear pricing."]],
    "Sunita Yadav": [[5, "Our balcony garden looks lovely now."], [5, "Knows plants very well."]],
    "Demo Electrician": [[5, "Demo review: fan and lights fixed in one visit."], [4, "Demo review: good, tidy work."]]
  };
  const ins = db.prepare("INSERT INTO reviews (worker_id, customer_id, reviewer_name, rating, comment) VALUES (?, NULL, ?, ?, ?)");
  const names = ["Demo neighbour (demo)", "Demo customer (demo)", "Demo resident (demo)"];
  db.transaction(() => {
    for (const [name, list] of Object.entries(demoReviews)) {
      const w = db.prepare("SELECT id FROM workers WHERE name = ?").get(name);
      if (!w) continue;
      list.forEach(([rating, comment], i) => ins.run(w.id, names[i % names.length], rating, comment));
    }
  })();
}
}

// --- Seed demo accounts on FIRST run only, if users table is empty ---
async function seedDemoAccounts() {
  const count = db.prepare("SELECT COUNT(*) AS count FROM users").get().count;
  if (count !== 0) return;
  const mk = async (name, email, password, role) => {
    const hash = await bcrypt.hash(password, 12);
    return db.prepare("INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)")
      .run(name, email, hash, role).lastInsertRowid;
  };
  await mk("Project Admin", "admin@localworker.in", "Admin@123", "admin");
  await mk("Demo Customer", "customer@demo.in", "Demo@1234", "customer");
  const workerUserId = await mk("Demo Electrician", "worker@demo.in", "Demo@1234", "worker");
  db.prepare(`INSERT INTO workers (name, service, area, phone, price, rating, reviews, emoji, distance, background, status, user_id, lat, lng)
    VALUES (?, 'Electrician', 'Saket', '+911234567899', 450, 4.9, 32, '💡', '2.0 km away', '#fef3c7', 'approved', ?, 28.524, 77.206)`)
    .run("Demo Electrician", workerUserId);
  console.log("Demo accounts seeded: admin@localworker.in / customer@demo.in / worker@demo.in");
}

async function createAdminFromEnvironment() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) return;
  const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
  if (existing) return;
  const hash = await bcrypt.hash(password, 12);
  db.prepare("INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'admin')").run("Project Admin", email, hash);
  console.log(`Admin account created for ${email}`);
}

function requireLogin(req, res, next) {
  if (!req.session?.user) return res.status(401).json({ error: "Please log in first." });
  next();
}
function requireRole(role) {
  return (req, res, next) => {
    if (!req.session?.user) return res.status(401).json({ error: "Please log in first." });
    if (req.session.user.role !== role) return res.status(403).json({ error: "You do not have permission." });
    next();
  };
}
const isValidEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || "").trim());
const isValidDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) && !Number.isNaN(Date.parse(v));

// Health
app.get("/api/health", (req, res) => res.json({ status: "ok", service: "local-worker-finder", time: new Date().toISOString() }));

// Register
app.post("/api/register", async (req, res) => {
  try {
    const { name, email, password, role, service, area, phone, price, lat, lng } = req.body || {};
    if (!name || !String(name).trim() || String(name).trim().length < 2) return res.status(400).json({ error: "Enter your full name (at least 2 characters)." });
    if (!isValidEmail(email)) return res.status(400).json({ error: "Enter a valid email address." });
    if (!password || String(password).length < 8) return res.status(400).json({ error: "Password must be at least 8 characters." });
    if (!["customer", "worker"].includes(role)) return res.status(400).json({ error: "Choose a customer or worker account." });
    if (role === "worker") {
      if (!SERVICES.includes(String(service || "").trim())) return res.status(400).json({ error: "Choose a valid service from the list." });
      if (!AREAS.some((a) => a.area === String(area || "").trim())) return res.status(400).json({ error: "Choose a valid service area from the list." });
      if (!phone || !String(phone).trim() || !Number.isFinite(Number(price)) || Number(price) <= 0) {
        return res.status(400).json({ error: "Workers must provide service, area, phone, and a valid price." });
      }
    }
    const emailAddress = String(email).trim().toLowerCase();
    const passwordHash = await bcrypt.hash(String(password), 12);
    db.transaction(() => {
      const r = db.prepare("INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)").run(String(name).trim(), emailAddress, passwordHash, role);
      if (role === "worker") {
        const coords = Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))
          && Math.abs(Number(lat)) <= 90 && Math.abs(Number(lng)) <= 180
          ? { lat: Number(lat), lng: Number(lng) } : areaCoords(area);
        db.prepare(`INSERT INTO workers (name, service, area, phone, price, emoji, distance, background, status, user_id, lat, lng)
          VALUES (?, ?, ?, ?, ?, '🧑‍🔧', 'Nearby', '#e7f0e5', 'pending', ?, ?, ?)` )
          .run(String(name).trim(), String(service).trim(), String(area).trim(), String(phone).trim(), Number(price), r.lastInsertRowid, coords.lat, coords.lng);
      }
    })();
    res.status(201).json({ message: role === "worker" ? "Worker registration sent. Wait for admin approval." : "Customer account created. You can now log in." });
  } catch (error) {
    if (error.code === "SQLITE_CONSTRAINT_UNIQUE") return res.status(409).json({ error: "That email address is already registered." });
    console.error(error);
    res.status(500).json({ error: "Registration failed." });
  }
});

// Login / logout / me
app.post("/api/login", (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: "Enter your email and password." });
  const user = db.prepare("SELECT id, name, email, password_hash, role FROM users WHERE email = ?").get(String(email).trim().toLowerCase());
  if (!user || !bcrypt.compareSync(String(password), user.password_hash)) return res.status(401).json({ error: "Email or password is incorrect." });
  req.session.regenerate((error) => {
    if (error) { console.error(error); return res.status(500).json({ error: "Could not start your session." }); }
    req.session.user = { id: user.id, name: user.name, email: user.email, role: user.role };
    res.json({ user: req.session.user });
  });
});
app.get("/api/me", (req, res) => res.json({ user: req.session?.user || null }));
app.patch("/api/me", requireLogin, (req, res) => {
  const name = String(req.body?.name || "").trim();
  if (name.length < 2 || name.length > 80) return res.status(400).json({ error: "Name must be 2–80 characters." });
  db.prepare("UPDATE users SET name = ? WHERE id = ?").run(name, req.session.user.id);
  req.session.user.name = name;
  res.json({ user: req.session.user, message: "Name updated." });
});
app.post("/api/logout", requireLogin, (req, res) => {
  req.session.destroy((error) => {
    if (error) return res.status(500).json({ error: "Could not log out." });
    res.clearCookie("connect.sid");
    res.json({ message: "Logged out." });
  });
});

// Known areas with coordinates (for the area list and the map).
app.get("/api/areas", (req, res) => res.json(AREAS));

// Worker rows with live review aggregates (avg_rating / review_count from reviews table).
const WORKER_SELECT = `SELECT w.id, w.name, w.service, w.area, w.phone, w.price, w.rating, w.reviews, w.emoji,
  w.distance, w.background, w.lat, w.lng, w.experience_years, w.description,
  CASE WHEN COUNT(r.id) = 0 THEN NULL ELSE ROUND(AVG(r.rating), 1) END AS avg_rating,
  COUNT(r.id) AS review_count
  FROM workers w LEFT JOIN reviews r ON r.worker_id = w.id`;

// Workers — server-side filtering / sorting
app.get("/api/workers", (req, res) => {
  const { q, service, area, sort, minPrice, maxPrice, minRating, lat, lng } = req.query;
  const where = ["w.status = 'approved'"];
  const params = [];
  if (service && service !== "All") { where.push("w.service = ?"); params.push(String(service)); }
  if (area) { where.push("w.area LIKE ?"); params.push(`%${String(area)}%`); }
  if (q) { where.push("(w.name LIKE ? OR w.service LIKE ? OR w.area LIKE ?)"); const t = `%${String(q)}%`; params.push(t, t, t); }
  if (minPrice !== undefined && minPrice !== "" && Number.isFinite(Number(minPrice))) { where.push("w.price >= ?"); params.push(Number(minPrice)); }
  if (maxPrice !== undefined && maxPrice !== "" && Number.isFinite(Number(maxPrice))) { where.push("w.price <= ?"); params.push(Number(maxPrice)); }
  let order = "avg_rating DESC, review_count DESC";
  if (sort === "price" || sort === "price-asc") order = "w.price ASC";
  else if (sort === "price-desc") order = "w.price DESC";
  else if (sort === "rating") order = "avg_rating DESC, review_count DESC";
  else if (sort === "recommended") order = "avg_rating DESC, review_count DESC";
  const having = (minRating !== undefined && minRating !== "" && Number.isFinite(Number(minRating)) && Number(minRating) > 0)
    ? " HAVING avg_rating >= " + Number(minRating) : "";
  let workers = db.prepare(`${WORKER_SELECT} WHERE ${where.join(" AND ")} GROUP BY w.id${having} ORDER BY ${order}`).all(...params);
  const hasLoc = Number.isFinite(Number(lat)) && Number.isFinite(Number(lng));
  const centre = hasLoc ? { lat: Number(lat), lng: Number(lng) } : DELHI_CENTRE;
  workers = withDistance(workers, centre.lat, centre.lng);
  if (sort === "distance") workers.sort((a, b) => (a.distance_km ?? 999) - (b.distance_km ?? 999));
  res.json(workers);
});
app.get("/api/workers/:id", (req, res) => {
  const w = db.prepare(`${WORKER_SELECT} WHERE w.id = ? AND w.status = 'approved' GROUP BY w.id`).get(Number(req.params.id));
  if (!w) return res.status(404).json({ error: "Worker not found." });
  const { lat, lng } = req.query;
  if (Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))) {
    w.distance_km = w.lat != null && w.lng != null ? haversineKm(Number(lat), Number(lng), w.lat, w.lng) : null;
  }
  res.json(w);
});

// Reviews & ratings (v5)
app.get("/api/workers/:id/reviews", (req, res) => {
  const worker = db.prepare("SELECT id FROM workers WHERE id = ? AND status = 'approved'").get(Number(req.params.id));
  if (!worker) return res.status(404).json({ error: "Worker not found." });
  const rows = db.prepare(`SELECT r.id, r.worker_id, r.customer_id, r.reviewer_name, r.rating, r.comment, r.created_at,
      u.name AS customer_name
    FROM reviews r LEFT JOIN users u ON u.id = r.customer_id
    WHERE r.worker_id = ? ORDER BY r.id DESC`).all(worker.id);
  const agg = db.prepare("SELECT COUNT(*) AS c, AVG(rating) AS a FROM reviews WHERE worker_id = ?").get(worker.id);
  res.json({
    worker_id: worker.id,
    avg_rating: agg.c ? Math.round(agg.a * 10) / 10 : null,
    review_count: agg.c,
    reviews: rows.map((r) => ({ ...r, reviewer_name: r.customer_name || r.reviewer_name }))
  });
});
app.post("/api/workers/:id/reviews", requireRole("customer"), (req, res) => {
  const workerId = Number(req.params.id);
  const worker = db.prepare("SELECT id FROM workers WHERE id = ? AND status = 'approved'").get(workerId);
  if (!worker) return res.status(404).json({ error: "Worker not found." });
  const rating = Number(req.body?.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return res.status(400).json({ error: "Choose a rating from 1 to 5 stars." });
  const comment = String(req.body?.comment || "").trim();
  if (comment.length > 500) return res.status(400).json({ error: "Comment must be 500 characters or less." });
  // One review per customer per worker: re-reviewing updates the existing review.
  db.prepare(`INSERT INTO reviews (worker_id, customer_id, reviewer_name, rating, comment)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(worker_id, customer_id) WHERE customer_id IS NOT NULL
    DO UPDATE SET rating = excluded.rating, comment = excluded.comment, reviewer_name = excluded.reviewer_name, created_at = CURRENT_TIMESTAMP`)
    .run(workerId, req.session.user.id, req.session.user.name, rating, comment);
  const agg = db.prepare("SELECT COUNT(*) AS c, AVG(rating) AS a FROM reviews WHERE worker_id = ?").get(workerId);
  res.status(201).json({ message: "Review saved. Thank you!", avg_rating: Math.round(agg.a * 10) / 10, review_count: agg.c });
});

// Favorites
app.get("/api/favorites", requireRole("customer"), (req, res) => {
  const rows = db.prepare("SELECT worker_id FROM favorites WHERE user_id = ?").all(req.session.user.id);
  res.json(rows.map((r) => r.worker_id));
});
app.get("/api/favorites/details", requireRole("customer"), (req, res) => {
  const rows = db.prepare(`SELECT w.id, w.name, w.service, w.area, w.phone, w.price, w.rating, w.reviews, w.emoji, w.distance, w.background, w.lat, w.lng, w.experience_years, w.description,
      CASE WHEN COUNT(r.id) = 0 THEN NULL ELSE ROUND(AVG(r.rating), 1) END AS avg_rating, COUNT(r.id) AS review_count
    FROM favorites f JOIN workers w ON w.id = f.worker_id LEFT JOIN reviews r ON r.worker_id = w.id
    WHERE f.user_id = ? AND w.status = 'approved' GROUP BY w.id ORDER BY f.created_at DESC`).all(req.session.user.id);
  res.json(rows);
});
app.post("/api/favorites/:workerId", requireRole("customer"), (req, res) => {
  const workerId = Number(req.params.workerId);
  const worker = db.prepare("SELECT id FROM workers WHERE id = ? AND status = 'approved'").get(workerId);
  if (!worker) return res.status(404).json({ error: "Worker not found." });
  db.prepare("INSERT OR IGNORE INTO favorites (user_id, worker_id) VALUES (?, ?)").run(req.session.user.id, workerId);
  res.json({ message: "Favorite saved." });
});
app.delete("/api/favorites/:workerId", requireRole("customer"), (req, res) => {
  db.prepare("DELETE FROM favorites WHERE user_id = ? AND worker_id = ?").run(req.session.user.id, Number(req.params.workerId));
  res.json({ message: "Favorite removed." });
});

// Bookings
app.post("/api/bookings", requireRole("customer"), (req, res) => {
  const { workerId, requestedDate, description } = req.body || {};
  const id = Number(workerId);
  const worker = db.prepare("SELECT id FROM workers WHERE id = ? AND status = 'approved'").get(id);
  if (!worker) return res.status(400).json({ error: "Choose a valid worker." });
  if (!isValidDate(requestedDate)) return res.status(400).json({ error: "Choose a valid date." });
  const today = new Date(); today.setHours(0, 0, 0, 0);
  if (new Date(requestedDate) < today) return res.status(400).json({ error: "Date cannot be in the past." });
  if (!description || !String(description).trim() || String(description).trim().length < 5) return res.status(400).json({ error: "Describe the job (at least 5 characters)." });
  const result = db.prepare("INSERT INTO bookings (customer_id, worker_id, requested_date, description) VALUES (?, ?, ?, ?)")
    .run(req.session.user.id, id, String(requestedDate), String(description).trim());
  res.status(201).json({ id: result.lastInsertRowid, message: "Booking request sent." });
});
app.get("/api/bookings", requireLogin, (req, res) => {
  const user = req.session.user;
  let bookings = [];
  if (user.role === "customer") {
    bookings = db.prepare(`SELECT b.*, w.name AS worker_name, w.service, w.price AS worker_price, w.area AS worker_area FROM bookings b LEFT JOIN workers w ON w.id = b.worker_id WHERE b.customer_id = ? ORDER BY b.id DESC`).all(user.id);
  } else if (user.role === "worker") {
    bookings = db.prepare(`SELECT b.*, u.name AS customer_name, u.email AS customer_email, w.service FROM bookings b LEFT JOIN workers w ON w.id = b.worker_id JOIN users u ON u.id = b.customer_id WHERE w.user_id = ? ORDER BY b.id DESC`).all(user.id);
  } else if (user.role === "admin") {
    bookings = db.prepare(`SELECT b.*, u.name AS customer_name, w.name AS worker_name, w.service, w.price AS worker_price, w.area AS worker_area FROM bookings b LEFT JOIN workers w ON w.id = b.worker_id LEFT JOIN users u ON u.id = b.customer_id ORDER BY b.id DESC`).all();
  }
  res.json(bookings);
});
app.patch("/api/bookings/:id", requireLogin, (req, res) => {
  const { status } = req.body || {};
  const id = Number(req.params.id);
  const user = req.session.user;
  const booking = db.prepare(`SELECT b.*, w.user_id AS worker_user_id FROM bookings b LEFT JOIN workers w ON w.id = b.worker_id WHERE b.id = ?`).get(id);
  if (!booking) return res.status(404).json({ error: "Booking not found." });
  const allowed = { customer: { requested: ["cancelled"], accepted: ["cancelled"] }, worker: { requested: ["accepted", "declined"], accepted: ["completed"] } };
  if (user.role === "customer") {
    if (booking.customer_id !== user.id) return res.status(403).json({ error: "This is not your booking." });
    if (!(allowed.customer[booking.status] || []).includes(status)) return res.status(400).json({ error: `Cannot change a ${booking.status} booking to ${status}. Customers can only cancel a requested or accepted booking.` });
  } else if (user.role === "worker") {
    if (booking.worker_user_id !== user.id) return res.status(403).json({ error: "This booking is not for you." });
    if (!(allowed.worker[booking.status] || []).includes(status)) return res.status(400).json({ error: `Cannot change a ${booking.status} booking to ${status}.` });
  } else {
    return res.status(403).json({ error: "Admins cannot change booking status here." });
  }
  db.prepare("UPDATE bookings SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(status, id);
  res.json({ message: `Booking ${status}.` });
});

// Worker profile (own)
app.get("/api/worker/profile", requireRole("worker"), (req, res) => {
  const w = db.prepare(`SELECT w.id, w.name, w.service, w.area, w.phone, w.price, w.rating, w.reviews, w.emoji, w.distance, w.background, w.status, w.lat, w.lng, w.experience_years, w.description,
      CASE WHEN COUNT(r.id) = 0 THEN NULL ELSE ROUND(AVG(r.rating), 1) END AS avg_rating, COUNT(r.id) AS review_count
    FROM workers w LEFT JOIN reviews r ON r.worker_id = w.id WHERE w.user_id = ? GROUP BY w.id`).get(req.session.user.id);
  if (!w) return res.status(404).json({ error: "No worker profile found." });
  res.json(w);
});
app.patch("/api/worker/profile", requireRole("worker"), (req, res) => {
  const { service, area, phone, price, lat, lng } = req.body || {};
  if (!SERVICES.includes(String(service || "").trim())) return res.status(400).json({ error: "Choose a valid service from the list." });
  if (!AREAS.some((a) => a.area === String(area || "").trim())) return res.status(400).json({ error: "Choose a valid service area from the list." });
  if (!phone || !String(phone).trim() || !Number.isFinite(Number(price)) || Number(price) <= 0) {
    return res.status(400).json({ error: "Service, area, phone and a valid price are required." });
  }
  const coords = Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))
    && Math.abs(Number(lat)) <= 90 && Math.abs(Number(lng)) <= 180
    ? { lat: Number(lat), lng: Number(lng) } : areaCoords(area);
  const r = db.prepare("UPDATE workers SET service = ?, area = ?, phone = ?, price = ?, lat = ?, lng = ? WHERE user_id = ?")
    .run(String(service).trim(), String(area).trim(), String(phone).trim(), Number(price), coords.lat, coords.lng, req.session.user.id);
  if (r.changes === 0) return res.status(404).json({ error: "No worker profile found." });
  res.json({ message: "Worker profile updated." });
});

// Admin
app.get("/api/admin/pending-workers", requireRole("admin"), (req, res) => {
  res.json(db.prepare("SELECT id, name, service, area, phone, price FROM workers WHERE status = 'pending' ORDER BY id ASC").all());
});
app.get("/api/admin/stats", requireRole("admin"), (req, res) => {
  const one = (sql) => db.prepare(sql).get().count;
  res.json({
    users: one("SELECT COUNT(*) AS count FROM users"),
    customers: one("SELECT COUNT(*) AS count FROM users WHERE role = 'customer'"),
    workers: one("SELECT COUNT(*) AS count FROM users WHERE role = 'worker'"),
    approvedWorkers: one("SELECT COUNT(*) AS count FROM workers WHERE status = 'approved'"),
    pendingWorkers: one("SELECT COUNT(*) AS count FROM workers WHERE status = 'pending'"),
    totalWorkers: one("SELECT COUNT(*) AS count FROM workers"),
    bookings: one("SELECT COUNT(*) AS count FROM bookings"),
    pendingBookings: one("SELECT COUNT(*) AS count FROM bookings WHERE status = 'requested'"),
    reviews: one("SELECT COUNT(*) AS count FROM reviews")
  });
});
app.get("/api/admin/workers", requireRole("admin"), (req, res) => {
  res.json(db.prepare(`SELECT w.*, u.email AS user_email FROM workers w LEFT JOIN users u ON u.id = w.user_id ORDER BY w.id DESC`).all());
});
app.get("/api/admin/users", requireRole("admin"), (req, res) => {
  res.json(db.prepare("SELECT id, name, email, role, created_at FROM users ORDER BY id DESC").all());
});
app.get("/api/admin/bookings", requireRole("admin"), (req, res) => {
  res.json(db.prepare(`SELECT b.*, u.name AS customer_name, w.name AS worker_name, w.service, w.price AS worker_price, w.area AS worker_area FROM bookings b LEFT JOIN workers w ON w.id = b.worker_id LEFT JOIN users u ON u.id = b.customer_id ORDER BY b.id DESC`).all());
});
app.patch("/api/admin/workers/:id", requireRole("admin"), (req, res) => {
  const { status } = req.body || {};
  if (!["approved", "rejected"].includes(status)) return res.status(400).json({ error: "Status must be approved or rejected." });
  const r = db.prepare("UPDATE workers SET status = ? WHERE id = ? AND status = 'pending'").run(status, Number(req.params.id));
  if (r.changes === 0) return res.status(404).json({ error: "Pending worker not found." });
  res.json({ message: `Worker ${status}.` });
});
app.delete("/api/admin/workers/:id", requireRole("admin"), (req, res) => {
  const id = Number(req.params.id);
  const w = db.prepare("SELECT id FROM workers WHERE id = ?").get(id);
  if (!w) return res.status(404).json({ error: "Worker not found." });
  db.transaction(() => {
    db.prepare("DELETE FROM favorites WHERE worker_id = ?").run(id);
    // Delete the worker's bookings too, so no booking is left pointing at a deleted worker.
    db.prepare("DELETE FROM bookings WHERE worker_id = ?").run(id);
    db.prepare("DELETE FROM reviews WHERE worker_id = ?").run(id);
    db.prepare("DELETE FROM workers WHERE id = ?").run(id);
  })();
  res.json({ message: "Worker deleted, along with their favourites and bookings." });
});

// Protected pages — before express.static
function redirectIfLoggedIn(req, res, next) {
  if (req.session?.user) return res.redirect(req.session.user.role === "admin" ? "/admin.html" : "/index.html");
  next();
}
app.get("/", (req, res) => { if (!req.session?.user) return res.redirect("/login.html"); res.sendFile(path.join(projectFolder, "index.html")); });
app.get("/index.html", (req, res) => { if (!req.session?.user) return res.redirect("/login.html"); res.sendFile(path.join(projectFolder, "index.html")); });
app.get("/login.html", redirectIfLoggedIn, (req, res) => res.sendFile(path.join(projectFolder, "login.html")));
app.get("/register.html", redirectIfLoggedIn, (req, res) => res.sendFile(path.join(projectFolder, "register.html")));
app.get("/account.html", (req, res) => { if (!req.session?.user) return res.redirect("/login.html"); res.sendFile(path.join(projectFolder, "account.html")); });
app.get("/admin.html", (req, res) => { if (req.session?.user?.role !== "admin") return res.redirect("/login.html"); res.sendFile(path.join(projectFolder, "admin.html")); });

app.use(express.static(projectFolder));

seedDemoAccounts()
  .then(() => seedDemoProfilesAndReviews())
  .then(() => createAdminFromEnvironment())
  .then(() => { app.listen(PORT, "0.0.0.0", () => console.log(`Local Worker Finder is running at http://localhost:${PORT}`)); })
  .catch((error) => { console.error("Could not start server:", error); process.exit(1); });
