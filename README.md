# FreelancerHub

FreelancerHub is a client operations, invoicing, revenue analytics, and file-sharing workspace built for independent freelancers and boutique studios.

## Key Capabilities

- **Revenue Tracking Dashboard**: Real-time KPIs (collected revenue, outstanding receivables, overdue balances, collection rate) paired with 6-month and 12-month invoiced vs. collected charts.
- **Client Directory**: Manage active and retainer clients, net payment terms, hourly rates, and per-client portal links.
- **Itemized Invoicing**: Build multi-line invoices with automatic tax calculation, status tracking (`draft`, `sent`, `overdue`, `paid`), and print-ready PDF views.
- **Automated Payment Reminders**: Configure upcoming and overdue reminder rules, customize message templates with dynamic variables, run on-demand reminder sweeps, and inspect the immutable reminder audit log.
- **Dedicated Client Portals**: Share deliverables, contracts, and live invoice summaries via token-scoped client portal URLs (`/?portal=<token>`) with optional client feedback uploads.

## Tech Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Recharts, Lucide Icons
- **Cloud Sync & Auth**: Firebase Authentication (Google Sign-In) & Cloud Firestore with hardened security rules (`firestore.rules`)
- **Vercel & PostgreSQL Ready**: Includes `vercel.json`, PostgreSQL DDL schema (`db/schema.sql`), and a Vercel Cron serverless endpoint (`/api/reminders/cron`)

## Local Development

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy environment template and configure optional keys:
   ```bash
   cp .env.example .env
   ```
3. Run type-checks, security rules lint, and unit tests:
   ```bash
   npm run lint
   npm run lint:rules
   npm test
   ```
4. Start the development server:
   ```bash
   npm run dev
   ```

## Publishing to a Public GitHub Repository

1. Initialize Git (if not already initialized) and verify ignored files before committing:
   ```bash
   git init
   git status
   git add .
   git commit -m "Initial commit: FreelancerHub"
   ```
2. Push to your GitHub repository:
   ```bash
   git branch -M main
   git remote add origin https://github.com/<your-username>/freelancerhub.git
   git push -u origin main
   ```
3. **Fork / Contributor Firebase Config**: `firebase-applet-config.json` contains public Firebase Web SDK identifiers (never private admin credentials). Contributors forking the repository should replace `firebase-applet-config.json` with their own Firebase project web config and deploy `firestore.rules`.

## Deploying to Vercel with PostgreSQL

1. Import the GitHub repository in **Vercel** (`Framework Preset: Vite`, build command `npm run build`, output directory `dist`).
2. Provision a **PostgreSQL** database (Vercel Postgres, Neon, or Supabase) and execute `db/schema.sql` to create all tables and indexes.
3. Add the following Environment Variables in Vercel Project Settings:
   - `POSTGRES_URL` — your PostgreSQL connection string
   - `CRON_SECRET` — random secret token used by Vercel Cron to call `/api/reminders/cron`
   - `APP_URL` — your production Vercel domain
4. Install `pg` for the serverless cron endpoint (`npm install pg`). Vercel Cron (`vercel.json`) automatically triggers `/api/reminders/cron` daily at `09:00 UTC`.

## Security & License

- `.env*` files (except `.env.example`) are excluded via `.gitignore`. Never commit secrets or database credentials.
- Review and harden `firestore.rules` before broad production rollout.
- Licensed under the [MIT License](LICENSE).
