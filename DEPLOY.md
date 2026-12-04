# Publish Local Worker Finder FREE on the Web (Render)

This guide shows you, step by step, how to put this website on the
internet for free, so anyone can open it in their browser. No coding
is needed — you only need free accounts on GitHub and Render.

Time needed: about 20–30 minutes the first time.

## What you need

- This project folder (unzipped on your computer)
- A free GitHub account — https://github.com
- A free Render account — https://render.com (you can sign up with GitHub)

## Step 1 — Unzip the project

Unzip the project file on your computer. You should see folders and
files like `backend/`, `index.html`, `package.json`, `render.yaml`,
`Procfile` and this file (`DEPLOY.md`).

Do **not** upload the `node_modules` folder or the `workers.db` file —
they are created automatically later. (The zip file does not include
them anyway.)

## Step 2 — Put the project on GitHub

GitHub stores your code. Render reads the code from GitHub.

### Option A — Upload in the browser (easiest, no git needed)

1. Go to https://github.com and sign in.
2. Click the **+** at the top right, then **New repository**.
3. Repository name: `local-worker-finder`
4. Choose **Public** (a private repo also works, but Public is simplest).
5. Click **Create repository**.
6. On the new repository page, click **uploading an existing file**.
7. Drag all the project files and folders into the upload area
   (`backend/`, `index.html`, `login.html`, `register.html`,
   `account.html`, `admin.html`, `script.js`, `style.css`,
   `package.json`, `render.yaml`, `Procfile`, `.node-version`,
   `README.md`, `DEPLOY.md`, `.env.example`, `.gitignore`, `run.sh`,
   `tests/` and the other `.js` files).
8. Click **Commit changes**.

### Option B — Push with git (if you already use git)

```bash
cd local-worker-finder
git init
git add .
git commit -m "Local Worker Finder v5"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/local-worker-finder.git
git push -u origin main
```

Replace `YOUR-USERNAME` with your GitHub username.

## Step 3 — Create a free Render account

1. Go to https://render.com and click **Get Started**.
2. Sign up with your GitHub account (this makes connecting the
   repository easy).
3. Confirm your email if asked.

## Step 4 — Create the web service

1. In the Render dashboard, click **New +** (top right), then
   **Web Service**.
2. Choose **Build and deploy from a Git repository**, then click
   **Next**.
3. Find and select your `local-worker-finder` repository.
   (If it is not listed, click **Configure account** and give Render
   access to that repository.)
4. Render will find the `render.yaml` file in the project and fill in
   most of the settings for you. Check them:
   - **Name:** `local-worker-finder`
   - **Region:** Singapore (closest to India)
   - **Branch:** `main`
   - **Runtime:** Node
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Plan:** **Free** — check this carefully. Do not choose a paid plan.
5. Click **Create Web Service** (or **Deploy**).

## Step 5 — Environment variables

Render reads `render.yaml` and sets these for you:

- `NODE_ENV` = `production`
- `SESSION_SECRET` = generated automatically (a long random value)

You do **not** need to set those yourself.

Optional — your own admin account:

- `ADMIN_EMAIL` and `ADMIN_PASSWORD` are left empty on purpose.
  If you leave them empty, the demo admin account still works:
  **admin@localworker.in / Admin@123**
- If you want your own admin, go to the service in Render →
  **Environment** → **Add Environment Variable**, add
  `ADMIN_EMAIL` and `ADMIN_PASSWORD`, save, and Render will redeploy.
  The demo admin is only created on the very first run, when no users
  exist yet, so set your admin before the first deploy if you want
  it to be the only admin.

## Step 6 — Wait for the deploy, then open your site

1. Render will build the project. This takes 1–3 minutes the first time.
   Watch the **Logs** tab — you should see:
   `Local Worker Finder is running at http://localhost:3000`
   (that is the message inside Render; your public link is different).
2. When the status shows **Live**, your site is online at a link like:
   `https://local-worker-finder.onrender.com`
   (the exact name is shown at the top of the Render dashboard).
3. Open that link in your browser. You should see the Local Worker
   Finder home page.
4. Log in with a demo account to test it:

| Role | Email | Password |
| --- | --- | --- |
| Admin | admin@localworker.in | Admin@123 |
| Customer | customer@demo.in | Demo@1234 |
| Worker | worker@demo.in | Demo@1234 |

If the first visit is slow, see the limits below — that is normal on
the free plan.

## Step 7 — Updating the site later

Change a file, upload the new version to the same GitHub repository
(same steps as Step 2), and Render will redeploy the site
automatically. You do not need to create a new service.

---

## HONEST FREE-TIER LIMITS — please read this before you share the link

- **The site sleeps when nobody visits it.** On Render's free plan,
  the service spins down after about **15 minutes with no visitors**.
  The first visit after that takes **30–60 seconds** to wake up —
  the page will look like it is loading, then it will open. After
  that, it is fast until it sleeps again. This is normal on the free
  plan and is not a bug in the code.
- **Data does not survive a redeploy or restart.** The site stores
  users, workers and bookings in a SQLite file (`workers.db`) on the
  free instance's disk. **That file is wiped when Render redeploys or
  restarts the service.** So a customer account, worker profile or
  booking created on the live site will disappear after the next
  deploy. The 9 demo workers and the 3 demo accounts are re-seeded
  automatically on first run, so the site always comes back with the
  demo workers — but anything your visitors created is lost.
  For permanent data you need a paid Render disk or a separate
  hosted database (for example Render PostgreSQL, which is also
  available on a paid plan).
- **Free plan is for a demo / college project.** It is not suitable
  for a real business with paying customers — for that you would need
  a paid plan and a real database.
- **The map needs internet.** The map tiles load from Leaflet /
  OpenStreetMap. If the visitor is offline, the map shows a message
  and the worker list still works.
- **Demo data.** The sample workers and phone numbers are examples
  only, not real people. This is labelled on the home page.

## Troubleshooting

- **"Application failed to respond" / page never loads:** wait a
  minute and refresh — the free service may still be waking up or
  building. Check the Render **Logs** tab for errors.
- **Login does not keep me logged in:** make sure you opened the
  site with `https://` (not `http://`). In production the login
  cookie is Secure, so it only works over HTTPS — Render gives you
  HTTPS automatically.
- **"Build failed" / deploy crashes (segfault, status 139):** check
  that `package.json`, `render.yaml` and `Procfile` are all in the
  repository, and that the Node version is **22** — `.node-version`
  says 22, and the live Render service also sets the
  `NODE_VERSION=22` environment variable. Node 20 crashed on
  Render's free tier with better-sqlite3, so keep Node 22 if you
  ever recreate the service.
- **My admin / demo login does not work:** the demo accounts are
  created only on the very first run, when the users table is empty.
  If you set `ADMIN_EMAIL` / `ADMIN_PASSWORD` after the first deploy,
  they will not create a new admin on an existing database — change
  them before the first deploy, or log in with the demo admin and
  manage users from the admin dashboard.
