# Deployment runbook

Two external services are needed: **Neon** (Postgres) and **Vercel** (hosting).
Both have free tiers and neither needs a credit card.

## 1. Database — Neon

1. Go to <https://neon.tech> → **Sign up** (GitHub login is fastest).
2. **Create project** → name it `restaurant-analytics`, pick the region closest to you.
3. On the project dashboard click **Connect** and copy the connection string. It looks like:

   ```
   postgresql://neondb_owner:AbC123...@ep-cool-name-123456.us-east-2.aws.neon.tech/neondb?sslmode=require
   ```

   Use the **pooled** connection string if Neon offers both (host contains `-pooler`).

4. Keep it handy — it goes into Vercel and into the seeding command.

## 2. GitHub

```bash
gh auth login          # GitHub.com → HTTPS → login with a browser
gh repo create restaurant-analytics --public --source . --remote origin --push
```

Or without the CLI: create the repo on github.com, then

```bash
git remote add origin https://github.com/<you>/restaurant-analytics.git
git branch -M main
git push -u origin main
```

## 3. Vercel

### Option A — dashboard (recommended)

1. <https://vercel.com/new> → **Import Git Repository** → pick `restaurant-analytics`.
2. Framework preset: **Next.js** (auto-detected). Leave build settings alone —
   `npm run build` already runs `prisma generate && next build`.
3. **Environment Variables** → add both for *Production*, *Preview* and *Development*:

   | Key | Value |
   | --- | --- |
   | `DATABASE_URL` | the Neon string from step 1 |
   | `AUTH_SECRET` | 32+ random chars: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |

4. **Deploy**. First build takes ~2 minutes.

### Option B — CLI

```bash
npx vercel login
npx vercel --prod
# then add the two env vars in the dashboard and redeploy, or:
npx vercel env add DATABASE_URL production
npx vercel env add AUTH_SECRET production
npx vercel --prod
```

## 4. Create the schema and demo data (once)

Run these locally, pointing at the production database:

```bash
# Windows PowerShell
$env:DATABASE_URL="postgresql://...neon.tech/neondb?sslmode=require"
npx prisma db push
npm run db:seed
```

```bash
# macOS / Linux
DATABASE_URL="postgresql://...neon.tech/neondb?sslmode=require" npx prisma db push
DATABASE_URL="postgresql://...neon.tech/neondb?sslmode=require" npm run db:seed
```

Then open the Vercel URL and sign in with `admin@bistro.dev` / `Admin@123`.

## 5. After deploying

- **Change the demo passwords** or delete the demo users before sharing the URL publicly.
  The seed accounts are intentionally public credentials.
- Redeploying after a schema change: run `npx prisma db push` against production again,
  then push to GitHub.
- Neon free tier suspends idle databases; the first request after a pause takes a second
  or two to wake up.

## Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| Login page loads but sign-in says "Invalid email or password" | Seed was never run against this database. Run step 4. |
| `AUTH_SECRET must be set…` | Env var missing or shorter than 32 chars in Vercel. |
| Build fails at `prisma generate` | `DATABASE_URL` not set in Vercel env vars (Prisma needs it at build time). |
| `Can't reach database server` | Neon project paused, or the connection string is missing `?sslmode=require`. |
| Dashboard empty, no errors | Database connected but no rows — run `npm run db:seed`. |
