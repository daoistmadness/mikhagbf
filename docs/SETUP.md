# Local Setup Guide (SETUP.md)

Follow these steps to get the GBF Roster Manager running on your local machine.

## 1. Prerequisites
- **Node.js**: v18 or higher.
- **Bun**: Fast package manager and runner. [Install Bun](https://bun.sh/).
- **Cloudflare Account**: Required for D1 database and deployment.
- **Wrangler CLI**: `npm install -g wrangler`.

## 2. Clone and Install
```bash
git clone https://github.com/yourusername/mikhagbf.git
cd mikhagbf
bun install
```

## 3. Database Configuration (Cloudflare D1)

### Create the Database
Create a new D1 database on Cloudflare:
```bash
wrangler d1 create gbf-account-db
```
Copy the `database_id` from the output.

### Update `wrangler.toml`
Open `wrangler.toml` and replace the `database_id` with yours:
```toml
[[d1_databases]]
binding = "DB"
database_name = "gbf-account-db"
database_id = "YOUR_DATABASE_ID_HERE"
```

> [!NOTE]
> Ensure `compatibility_flags = ["nodejs_compat"]` is present in your `wrangler.toml`. This is required for SvelteKit internals.

### Run Migrations (Local)
Push the schema to your local development database:
```bash
wrangler d1 migrations apply DB --local
```

## 4. Development Modes

### The Main Dev Environment
Use the provided script to start the full environment (Vite + Wrangler + Local D1):
```bash
./start-dev.sh
```
This runs `wrangler dev` which emulates the Cloudflare Pages environment, including the D1 binding.

### Vite Dev vs. Wrangler Dev
- **`bun run dev` (Vite)**: Faster HMR, but **D1 bindings will not work** unless you use a mock.
- **`wrangler dev`**: Accurate production-like environment. **Recommended for most development.**

## 5. First Sync Walkthrough
1.  Start the app and navigate to `http://localhost:5173/sync-tool`.
2.  Click **"Fetch from Wiki"** for Characters.
3.  Wait for the progress bar to complete (collects ~700-1000 rows).
4.  Click **"Import to DB"**.
5.  Repeat for Weapons and Summons.

## 6. Troubleshooting

### Wrangler 4 Upgrade
This project requires Wrangler v4.90.0 or higher. If you see EOL (End of Life) warnings for Wrangler 3, upgrade immediately:
```bash
npm install --save-dev wrangler@4
```

### Missing Drizzle Tables
If you modify `schema.ts`, you must generate a new migration:
```bash
bunx drizzle-kit generate
wrangler d1 migrations apply DB --local
```
