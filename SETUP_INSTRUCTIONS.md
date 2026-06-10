# SiteLog Setup Instructions

Two files changed from the original: **SiteLog.jsx** and **package.json**.
Replace your existing copies with these before deploying.

---

## What was fixed

- **Password not saving** — Firebase was re-initializing on every call, which crashes silently on most phones. Now uses a singleton pattern so it only initializes once.
- **New phone shows setup screen again** — Fixed. When a new phone opens the app, it checks Firebase first. If your team is already set up, it goes straight to the login screen.
- **Employee/team changes not syncing** — Adding, editing, or removing employees now saves to Firebase immediately and updates all devices in real time.
- **Share link** — New "Copy Share Link" button in Settings. Send this link to your team once. When they tap it, the app auto-connects to your Firebase — they just pick their name and log in.
- **Crash fix in Clear All Data** — The original had a JavaScript syntax error in that function.

---

## Step 1 — Firebase setup (5 minutes)

1. Go to **firebase.google.com** and sign in with your Google account.
2. Click **Add project** → name it `SiteLog` → disable Google Analytics → Create project.
3. Once it loads, click the **`</>`** (web) icon to add a web app.
4. App nickname: `SiteLog` → click **Register app**.
5. Copy the config object that appears. It looks like:
   ```json
   {
     "apiKey": "AIzaSyD...",
     "authDomain": "sitelog-abc.firebaseapp.com",
     "projectId": "sitelog-abc",
     "storageBucket": "sitelog-abc.appspot.com",
     "messagingSenderId": "123456789",
     "appId": "1:123...",
     "databaseURL": "https://sitelog-abc-default-rtdb.firebaseio.com"
   }
   ```
   **Important:** Make sure the config includes `"databaseURL"`. If it doesn't appear, come back after Step 6 and copy it again.

6. In the left sidebar, go to **Build → Realtime Database** → **Create Database**.
   - Choose your region → Start in **test mode** → Enable.

7. After creating the database, copy the URL shown at the top (looks like `https://sitelog-abc-default-rtdb.firebaseio.com`). If your config from step 5 didn't include `databaseURL`, add it manually:
   ```json
   "databaseURL": "https://sitelog-abc-default-rtdb.firebaseio.com"
   ```

---

## Step 2 — GitHub (5 minutes)

1. Go to **github.com** → click **+** → **New repository**.
2. Name: `sitelog` → Public → **Create repository**.
3. Replace the files in your project folder with the new `SiteLog.jsx` and `package.json`.
4. In your terminal, `cd` into your project folder and run:

```bash
npm install
git init
git add .
git commit -m "Initial SiteLog"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/sitelog.git
git push -u origin main
```

Replace `YOUR_USERNAME` with your actual GitHub username.

---

## Step 3 — Vercel (3 minutes)

1. Go to **vercel.com** → sign up with GitHub.
2. Click **New Project** → find your `sitelog` repo → **Import**.
3. Framework should auto-detect as **Vite** — leave everything else as default.
4. Click **Deploy**. Wait 2-3 minutes.
5. Your app is live at something like `https://sitelog.vercel.app`.

---

## Step 4 — First-time app setup (2 minutes)

Do this once on **your phone** (the supervisor):

1. Open your Vercel URL.
2. Paste your Firebase config JSON into the text box and click **Connect to Firebase**.
3. Enter your name, set a password, add your employees one by one.
4. Click **Start SiteLog**.

---

## Step 5 — Share with your team

1. Log in as Supervisor.
2. Tap **Settings** → **Copy Share Link**.
3. Send that link to every employee via text.
4. They tap the link, the app opens already connected to Firebase. They select their name → Login as Employee. Done.

They never need to enter any Firebase config. The link does it automatically.

---

## Troubleshooting

**"Could not connect to Firebase" error**
- Check your config JSON is complete and includes `databaseURL`.
- Go to Firebase Console → Realtime Database and confirm the database was created.
- Check the Rules tab — should say `".read": true, ".write": true` (test mode).

**Password always wrong**
- The password is saved in Firebase. If you're unsure what it is, go to Firebase Console → Realtime Database → and look under `config/password`. You can edit it directly there.

**New phone goes to setup screen instead of login**
- This means Firebase isn't connected yet on that phone. Either:
  a) Send them the Share Link from Settings (easiest), or
  b) Have them paste the Firebase config JSON manually.

**Updates not showing in real time**
- Make sure all phones are using the exact same URL.
- Firebase test mode rules expire after 30 days. If syncing stops working after a month, go to Firebase → Realtime Database → Rules and re-save them.

---

## After deployment: lock down Firebase rules

The default "test mode" rules expire in 30 days. Before then, update them:

1. Firebase Console → Realtime Database → **Rules** tab.
2. Replace with:
```json
{
  "rules": {
    ".read": true,
    ".write": true
  }
}
```
3. Click **Publish**.

This keeps the app working indefinitely. (For higher security you'd add authentication, but this is fine for a private team app.)
