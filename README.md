# Local Worker Finder — Premium Edition v5

Find trusted local workers — plumbers, electricians, cleaners, carpenters,
painters, AC technicians and gardeners — see them on a map, and book them
in minutes.

## What's new in v5

- **Reviews & ratings** — customers rate workers 1–5 stars with an
  optional comment (one review per customer per worker; re-reviewing
  updates it). Card and profile ratings are real averages computed
  live from the `reviews` table (`avg_rating` / `review_count`).
  A few **demo reviews** are seeded for the sample workers so ratings
  are real from the database on first run — they are labelled
  "(demo)" in the reviewer name. Sample workers/phones remain demo data.
- **Worker profile view** — tap a worker's name/photo or "View
  profile" for experience, description, price, distance, phone,
  reviews, favourite, Book and write-a-review, all working.
- **Better search & filters** — live text search, service chips,
  area filter, max-price slider, minimum-rating filter, and sort by
  distance / rating / price low→high / price high→low, with a result
  count and a Clear filters button that resets everything.
- **Dark mode** — header toggle on every page (home, login, register,
  account, admin), saved in `localStorage`, following your system
  theme on first visit.
- **Booking timeline + Book again** — My Bookings shows
  requested → accepted → completed (or declined/cancelled) with
  dates, and finished bookings have a Book again button that opens
  the booking form prefilled with that worker and job.
- **Premium UI** — gradient-mesh hero with glass search bar,
  animated live counters (workers / areas / average rating),
  SVG service icons, skeleton loading, hover-lift cards, toasts.
- `.node-version` is now **22** (Node 20 segfaulted on Render's free
  tier with better-sqlite3; the live service also sets
  `NODE_VERSION=22`).

## What's new in v4

Production-ready for free hosting on Render: `trust proxy` + secure
session cookies behind a proxy, security headers, `0.0.0.0` binding,
`render.yaml` (free plan), `Procfile`, `.node-version` and a
step-by-step guide in `DEPLOY.md`. All v3 features (login, map/lat-lng,
favourites, bookings, admin) still work exactly as before.

## Publish free on Render

See **[DEPLOY.md](DEPLOY.md)** — a beginner-friendly, step-by-step
guide to publish this site free on Render (GitHub → Render, free plan).
**Free-tier limits, in short:** the site sleeps after ~15 min idle
(first visit takes 30–60 s to wake up), and SQLite data is wiped on
redeploy — demo workers and demo accounts are re-seeded on first run.
Full details are in `DEPLOY.md`.

Find trusted local workers — plumbers, electricians, cleaners, carpenters,
painters, AC technicians and gardeners — see them on a map, and book them
in minutes.

## How to run

```bash
npm install
npm start
```

Then open **http://localhost:3000**

`run.sh` does the same thing (`npm install` only if `node_modules` is missing,
then `npm start`).

## Demo logins

| Role | Email | Password |
| --- | --- | --- |
| Admin | admin@localworker.in | Admin@123 |
| Customer | customer@demo.in | Demo@1234 |
| Worker | worker@demo.in | Demo@1234 |

Demo accounts are seeded **on first run only, if the users table is empty**.
The demo worker is linked to an approved profile: **Demo Electrician, Saket, ₹450**.
You can also set a different admin with `ADMIN_EMAIL` / `ADMIN_PASSWORD`
(see `.env.example`).

## Location & map (new in v3)

- **Map on the home page** — Leaflet 1.9.4 with OpenStreetMap tiles, centred
  on Delhi (28.55, 77.21). Every worker in the current filtered list gets a
  marker; tap a marker for name, service, area, price and distance, with a
  **Book** button that opens the booking form. Each worker card also has a
  **View on map** button that scrolls to the map and opens that worker's
  popup.
- **📍 Use my location** — next to the search box. Uses your browser's
  geolocation (you will be asked for permission). On success the worker
  list is re-sorted nearest first, distances on the cards change to the
  computed “X.X km away”, the map centres on you with a “You are here”
  marker, and the heading changes to “People near you”. Use **Clear
  location** to go back to the default view. If you deny permission, or
  your browser cannot find you, you get a clear message and the list
  keeps working.
- **Area search** — the area box has a list of known Delhi areas
  (Green Park, Lajpat Nagar, South Extension, Hauz Khas, Saket,
  Malviya Nagar). Typing one filters the list and centres the map on it.
- **Sort by distance** — choose “Nearest first” in the sort box, or use
  `GET /api/workers?lat=28.55&lng=77.21&sort=distance`. Distances are
  computed on the server with the Haversine formula and returned as
  `distance_km`.
- **Workers choose their area** — when workers register or edit their
  profile they pick an area from a list (not free text), or tap
  “Use my location”. Their profile is placed at that area's coordinates.

## Features

- **Home (`/`)** — bright light theme, gradient hero with live stats
  (verified-worker count and average rating are computed from the real
  worker list, never hardcoded), search by service/area, browse by service
  (7 services), sort by Recommended / Highest rated / Lowest price /
  Nearest first, min/max price filter, Favourites-only filter, worker cards
  with rating, area, distance and price, and the map below.
- **Favourites (real)** — customers save/remove favourites via
  `POST` / `DELETE /api/favorites/:workerId`; saved state loads from the
  server on every visit. Favourite and Book buttons only appear for
  customers. Logged-out visitors see a single “Log in to book” button;
  workers and admins see one clear note explaining that only customers
  can book.
- **Booking (real)** — “Book now” opens a modal (date defaults to today
  in your local timezone, past dates blocked, job description required).
  Submits to `POST /api/bookings`, shows a toast and goes to My Account.
- **Login (`/login.html`)** — dark navy split-screen auth (deliberately
  different from the bright home page), brand panel, show/hide password,
  inline errors, loading state, one-click demo accounts. Logged-in users
  are redirected away from login/register.
- **Register (`/register.html`)** — dark navy split-screen auth,
  customer/worker toggle; worker fields (service and area from lists,
  phone, price) are required only for workers. Worker profiles start
  **pending** until an admin approves them.
- **My Account (`/account.html`, login required)** — profile (edit name),
  My Favourites (full cards with Book / Remove — Book opens the real
  booking form), My Bookings for customers (status, Cancel), Job Requests
  for workers (Accept / Decline / Complete), Worker Profile editor for
  workers (service / area from lists / phone / price, plus Use my location).
- **Admin (`/admin.html`, admin only)** — stat cards (users, approved
  workers, pending, bookings) and tabs for Pending / All Workers / Users /
  Bookings; approve/reject pending workers, delete a worker, view bookings.
  Deleting a worker also deletes that worker's favourites and bookings,
  so no booking is left pointing at a deleted worker.
- **Header (every page except login/register)** — shows the logged-in name
  + role badge, with Home, My Account, Admin (admin only) and a real Log out
  (`POST /api/logout`).
- **Premium UI** — emerald `#0F766E` + dark navy, Inter/system font stack,
  gradient hero, glass cards, soft shadows, rounded 16–20px corners,
  badges and pills, responsive on mobile (map stacks below the list,
  auth pages stack). No external CDN or web fonts except Leaflet for the
  map — everything else works offline.

## Sample workers (8, seeded on first run)

Ravi Kumar (Plumber, Green Park), Anita Sharma (Electrician, Lajpat Nagar),
Mohammed Ali (Cleaner, South Extension), Suresh Patel (Carpenter, Hauz Khas),
Priya Das (Painter, Saket), Imran Khan (Plumber, Malviya Nagar),
Rajesh Verma (AC Technician, Saket), Sunita Yadav (Gardener, Green Park) —
plus the demo worker above, so 9 workers are listed on first run.

**Demo data:** the sample workers and their phone numbers are examples
only — they are not real people and the numbers are not real contact
details. This is labelled on the home page and in this README.

## API

| Method | Route | Who |
| --- | --- | --- |
| GET | `/api/health` | anyone |
| GET | `/api/areas` | anyone |
| POST | `/api/register` | anyone |
| POST | `/api/login` | anyone |
| GET | `/api/me` | anyone |
| PATCH | `/api/me` | logged in |
| POST | `/api/logout` | logged in |
| GET | `/api/workers?q&service&area&sort&minPrice&maxPrice&lat&lng` | anyone |
| GET | `/api/workers/:id` | anyone |
| GET | `/api/favorites` | customer |
| GET | `/api/favorites/details` | customer |
| POST / DELETE | `/api/favorites/:workerId` | customer |
| POST | `/api/bookings` | customer |
| GET | `/api/bookings` | logged in |
| PATCH | `/api/bookings/:id` | customer (cancel own) / worker (accept/decline/complete own) |
| GET / PATCH | `/api/worker/profile` | worker (own) |
| GET | `/api/admin/stats` | admin |
| GET | `/api/admin/pending-workers` | admin |
| GET | `/api/admin/workers` | admin |
| GET | `/api/admin/users` | admin |
| GET | `/api/admin/bookings` | admin |
| PATCH | `/api/admin/workers/:id` | admin |
| DELETE | `/api/admin/workers/:id` | admin |

`GET /api/workers` returns `lat`, `lng` and (when `lat`/`lng` are given,
or with `sort=distance`) `distance_km` for every worker. `sort=distance`
sorts nearest first. Worker `service` and `area` are validated against
the known lists on registration and on profile edit. Booking status rules:
customer can cancel a `requested`/`accepted` booking; a worker can
accept/decline a `requested` booking and complete an `accepted` one.
Other transitions are rejected with 400.

## Honest limits

- The map needs internet: Leaflet and its tiles load from unpkg /
  OpenStreetMap. If they fail to load, the page shows
  “Map needs internet to load tiles — the worker list above still works”
  and nothing else breaks.
- Coordinates are **area-level approximations** (one point per Delhi
  area), not exact home addresses. “Use my location” uses your browser's
  location, which is approximate too.
- Sample phone numbers are demo data (see above). There is no SMS,
  payment or real phone verification — “Call” opens your phone app with
  the listed number.
- SQLite is local development storage; sessions are in-memory.

## Tech

Node.js, Express 5, better-sqlite3 (SQLite `workers.db`, created on first
run; `lat`/`lng` columns are added automatically to older databases and
backfilled from the worker's area), bcryptjs password hashing,
express-session (session regenerated on login). No new npm dependencies
were added. All rendering escapes HTML; forms validate on the client
and the server.

## Tests

```bash
npm test   # node --test tests/smoke.test.js
```

The smoke test checks the package layout, required routes and location
fields in `backend/server.js`, the map and Leaflet references on the home
page, that the login page has no dead “Back to home” link, that no
hardcoded hero stats or dead code remain, and that every page exists
with no dead `mailto:` links.
