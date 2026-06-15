# Cloud sync setup — step-by-step (beginner friendly)

This guide turns on **Sign in with Google** and **cross-device sync**. Take it
slowly; it's mostly clicking through two dashboards (Supabase and Google Cloud)
and copy-pasting a few values. ~20–30 minutes the first time.

The app already works **without** any of this (local-only). Nothing here is
required until you want sync.

**Your specific values** (used throughout — copy them somewhere handy):

| Thing | Value |
|---|---|
| Production app URL | `https://mitshivi-fe.github.io/sketches/` |
| Local dev URL | `http://localhost:3000/sketches` |
| GitHub repo | `mitshivi-fe/sketches` |

> Why two services? The app is a static site with **no server of its own**.
> **Supabase** is your database + login service. **Google** is the identity
> provider that actually verifies who you are. You wire them together once.

There are **5 values** you'll collect along the way. Keep a scratch note:

```
1. SUPABASE_PROJECT_URL   = (from Part 1)
2. SUPABASE_ANON_KEY      = (from Part 1)
3. SUPABASE_CALLBACK_URL  = (from Part 4 — looks like https://xxxx.supabase.co/auth/v1/callback)
4. GOOGLE_CLIENT_ID       = (from Part 3)
5. GOOGLE_CLIENT_SECRET   = (from Part 3)
```

---

# Part 1 — Create your Supabase project

1. Go to <https://supabase.com> and click **Start your project** / **Sign in**.
   Sign in with GitHub (easiest).
2. Click **New project**.
   - **Organization:** pick the default (or create one — any name).
   - **Name:** `sketches` (anything works).
   - **Database Password:** click **Generate a password**, then copy it and save
     it somewhere. (You won't need it for this app, but Supabase requires one.)
   - **Region:** pick the one closest to you.
   - Click **Create new project**. Wait ~2 minutes while it provisions.
3. When it's ready, get your two keys:
   - In the left sidebar, click the **gear / Project Settings**.
   - Click **API keys**(or **Data API**) .
   - Copy **Project URL** → this is your **`SUPABASE_PROJECT_URL`**
     (value #1). It looks like `https://abcdwxyz.supabase.co`.
   - Under **Project API keys**, copy the **`anon` `public`** key → this is your
     **`SUPABASE_ANON_KEY`** (value #2). It's a long string.

   > The `anon public` key is meant to be public — it's safe to put in the app.
   > Do **NOT** copy the `service_role` key (that one is secret; we never use it).

✅ You now have values #1 and #2.

---

# Part 2 — Create the database table

This makes a table to store sketches, and turns on security so each person only
sees their own.

1. In the Supabase left sidebar, click **SQL Editor** (the `</>` icon).
2. Click **+ New query**.
3. Paste this **entire** block and click **Run** (bottom-right, or Ctrl/Cmd+Enter):

```sql
create table public.sketches (
  id          uuid primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  title       text not null default 'Untitled',
  data        jsonb not null default '{"elements":[],"appState":{},"files":{}}',
  position    double precision not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz
);

alter table public.sketches enable row level security;

create policy "sketches_select" on public.sketches
  for select using (auth.uid() = user_id);
create policy "sketches_insert" on public.sketches
  for insert with check (auth.uid() = user_id);
create policy "sketches_update" on public.sketches
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "sketches_delete" on public.sketches
  for delete using (auth.uid() = user_id);

create index sketches_user_idx on public.sketches (user_id) where deleted_at is null;
```

4. You should see **“Success. No rows returned.”** at the bottom. That's correct.

> What this did: created the `sketches` table, turned on **Row Level Security**,
> and added 4 rules (“policies”) so every read/write is automatically filtered to
> `your account only`. This is the real security — even though the anon key is
> public, no one can read anyone else's sketches.

✅ Table ready.

---

# Part 3 — Create a Google OAuth client

This is the fiddliest part. It's done in a **different** dashboard: Google Cloud
Console. Go slowly.

## 3a. Create / pick a Google Cloud project

1. Go to <https://console.cloud.google.com>. Sign in with your Google account.
2. At the very top, click the **project dropdown** (says “Select a project” or a
   project name) → **New Project**.
   - **Name:** `sketches` → **Create**. Wait a few seconds.
3. Make sure the top dropdown now shows your new `sketches` project (select it if
   not).

## 3b. Configure the consent screen (who can log in & what they see)

1. Left menu (☰) → **APIs & Services** → **OAuth consent screen**.
   (If it shows a “Google Auth Platform / Get started” intro, click through it.)
2. Fill in:
   - **App name:** `Sketches`
   - **User support email:** your email
   - **Audience / User type:** choose **External**.
   - **Developer contact information:** your email.
   - Save / Continue through the remaining steps (Scopes, etc.) — you can leave
     them at defaults. Finish / **Back to dashboard**.
3. **Important — add yourself as a test user** (while the app is “Testing”):
   - On the OAuth consent screen / **Audience** page, find **Test users** →
     **+ Add users** → type **your own Gmail address** → **Save**.

   > While in “Testing” mode, ONLY emails listed here can sign in. If you skip
   > this you'll get an **“Access blocked / app not verified”** error later.
   > That's fine for personal use — you don't need to “publish” the app.

## 3c. Create the OAuth client ID

1. Left menu → **APIs & Services** → **Credentials**.
2. Click **+ Create Credentials** (top) → **OAuth client ID**.
3. **Application type:** **Web application**.
4. **Name:** `sketches-web` (any name).
5. Scroll to **Authorized redirect URIs** → **+ Add URI**. You'll paste **one**
   URI here, and it must be your **Supabase** callback (NOT your app URL):

   ```
   https://<your-project-ref>.supabase.co/auth/v1/callback
   ```

   Replace `<your-project-ref>` with the part of your `SUPABASE_PROJECT_URL`
   before `.supabase.co`. Example: if your URL is `https://abcdwxyz.supabase.co`,
   paste `https://abcdwxyz.supabase.co/auth/v1/callback`.

   This whole string is **`SUPABASE_CALLBACK_URL`** (value #3). Save it to your note.

6. Click **Create**.
7. A popup shows **Client ID** and **Client secret**:
   - Copy **Client ID** → **`GOOGLE_CLIENT_ID`** (value #4).
   - Copy **Client secret** → **`GOOGLE_CLIENT_SECRET`** (value #5).
   - (You can always find these again under **Credentials** later.)

✅ You now have values #3, #4, #5.

---

# Part 4 — Connect Google to Supabase

Back in the **Supabase** dashboard:

1. Left sidebar → **Authentication** (the people icon).
2. Click **Sign In / Providers** → find **Google** in the list → click it.
3. Toggle **Enable Sign in with Google** **ON**.
4. Paste:
   - **Client IDs** → your **`GOOGLE_CLIENT_ID`** (value #4)
   - **Client Secret (for OAuth)** → your **`GOOGLE_CLIENT_SECRET`** (value #5)
5. Notice Supabase shows a **Callback URL (for OAuth)** here — confirm it matches
   the `SUPABASE_CALLBACK_URL` you pasted into Google in Part 3c. They must be
   identical.
6. Click **Save**.

✅ Google is now wired to Supabase.

---

# Part 5 — Tell Supabase which app URLs are allowed

This is what lets the login redirect land back on your app.

1. Supabase → **Authentication** → **URL Configuration**.
2. **Site URL:** set to:
   ```
   https://mitshivi-fe.github.io/sketches/
   ```
3. **Redirect URLs** → **Add URL** for **each** of these (add all three):
   ```
   https://mitshivi-fe.github.io/sketches/
   http://localhost:3000/sketches
   http://localhost:3000/sketches/
   ```
4. **Save**.

> If any of these is missing you'll get a **“requested path is invalid”** error
> after Google sends you back. The `/sketches` part matters — it's the app's
> base path.

✅ Supabase setup complete.

---

# Part 6 — Run it locally (dev)

1. In the project folder, create a file named **`.env.local`** (right next to
   `package.json`). You can copy `.env.example` and rename it.
2. Put your two Supabase values in it:

   ```
   NEXT_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<your anon public key>
   ```
   (value #1 and value #2)

3. Stop the dev server if it's running, then start it again so it picks up the
   new file:
   ```
   npm run dev
   ```
4. Open <http://localhost:3000/sketches>. You should now see a **“Sign in with
   Google”** button in the bottom-left of the sidebar. Click it → choose your
   Google account → you land back signed in, with a small **green “Synced”** dot
   on your avatar.
5. Check it worked: in Supabase → **Table Editor** → `sketches` → you should see
   your sketch rows appear, with `user_id` filled in.

> `.env.local` is git-ignored — it stays on your machine and is never committed.

---

# Part 7 — Production (GitHub Pages)

The deployed site is built by GitHub Actions, so it needs the same two values as
**repository secrets** (they get baked into the build).

1. Go to your repo on GitHub: <https://github.com/mitshivi-fe/sketches>
2. **Settings** → left menu **Secrets and variables** → **Actions**.
3. Click **New repository secret**, add the first one:
   - **Name:** `NEXT_PUBLIC_SUPABASE_URL`
   - **Secret:** your Project URL (value #1) → **Add secret**
4. **New repository secret** again for the second:
   - **Name:** `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - **Secret:** your anon public key (value #2) → **Add secret**
5. Trigger a rebuild: either push any commit to `main`, or go to the **Actions**
   tab → the “Deploy Next.js site to Pages” workflow → **Run workflow**.
6. After it finishes (green check), open
   <https://mitshivi-fe.github.io/sketches/> and sign in. Your sketches from
   other devices/browsers (same Google account) will sync in.

> The deploy workflow (`.github/workflows/nextjs.yml`) is already set up to pass
> these secrets to the build — you only need to add the secret values.

✅ Done. Sign in on any device with the same Google account to see your sketches.

---

# Troubleshooting (the usual suspects)

| Symptom | Fix |
|---|---|
| **“Access blocked: Sketches has not completed verification”** | You're not on the test-user list. Google Cloud → OAuth consent screen → **Test users** → add your Gmail. (No need to publish/verify for personal use.) |
| **`redirect_uri_mismatch`** (Google error page) | The **Authorized redirect URI** in Google (Part 3c) must be exactly `https://<project-ref>.supabase.co/auth/v1/callback`. Check for typos / wrong project ref / missing `https`. |
| **“requested path is invalid”** (after returning to the app) | The app URL isn't in Supabase **Redirect URLs** (Part 5). Add the exact URL incl. `/sketches`. Local dev needs both with and without trailing slash. |
| **Sign-in button doesn't appear** | Env vars not loaded. Dev: confirm `.env.local` exists with both `NEXT_PUBLIC_…` lines and **restart `npm run dev`**. Prod: confirm both Actions secrets exist and you re-ran the deploy. |
| **Button appears but nothing syncs / red dot** | Open the browser console (F12). Check the table/policies from Part 2 ran successfully, and that the keys match the right project. |
| **Signed in but no sketches show on a new device** | Make sure it's the **same Google account**. Sync runs on sign-in, tab focus, and every 30s — give it a moment or switch tabs and back. |

---

## How sync behaves (quick reference)

- **Local-first:** changes save to your browser instantly and work offline; they
  push to the cloud in the background when signed in.
- **Merge:** on sign-in / reconnect / focus / every 30s, local and cloud
  reconcile **last-write-wins per sketch** (newest edit wins).
- **Guest migration:** sketches made before signing in are uploaded on first
  sign-in.
- **Deletes** propagate (a delete on one device removes it on the others).

### Known limitations (by design)

- Same sketch edited on two devices at once → last writer wins for the whole
  sketch (no live multi-cursor merge).
- Manual drag-order is per-device; titles, content, creation, and deletion sync.
- Signing into a **different** Google account on the same device clears this
  device's local sketches first (so data never leaks between accounts) — sync
  before switching.
