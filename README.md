# FirstRound AI

Hiring desk for the BrandBees Head of Sales screen.

## Local Day 1

1. Copy `.env.example` to `.env` and fill secrets.
2. `docker compose up -d db`
3. `npx prisma migrate dev --name init`
4. `npx prisma db seed`
5. `npm run dev`
6. Open `http://localhost:3000`

Voice needs `OPENAI_API_KEY` on the server. The browser never receives it.

Postgres is bound to `127.0.0.1` only. Production uses `docker-compose.prod.yml` with Caddy and no public database port.

Nightly backup: `powershell -File scripts/schedule-backup.ps1`. Keep 7 days in `backups/`.
Restore check (does not change the live database): `powershell -File scripts/restore-check.ps1 backups/firstround-YYYYMMDD-HHMMSS.sql`.

Local staging: `docker compose -p firstround-staging -f docker-compose.prod.yml -f docker-compose.staging-local.yml up -d --build` then open `https://localhost`. Trust Caddy's local certificate if the browser warns. Port 80 stays free for Laragon.
