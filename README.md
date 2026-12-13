# StockCheck

StockCheck is a Docker-first inventory management and stock intelligence application for small businesses. It uses a React/Vite client, an Express API, and MongoDB. Features are delivered in reviewable phases. The current implementation includes service health checks, database models and indexes, authentication, user-scoped product and category management, transactional stock movements, dashboard aggregations, and the corresponding inventory interfaces.

## Requirements

- Docker Desktop with Linux containers enabled
- Docker Compose v2
- Git (for source control)

Node.js and MongoDB do not need to be installed on Windows for the Docker workflow.

## Start locally

In PowerShell, from the repository folder:

```powershell
Copy-Item .env.example .env
$bytes = New-Object byte[] 48
$rng = [Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($bytes)
$secret = [Convert]::ToBase64String($bytes)
(Get-Content .env -Raw).Replace('replace-with-a-random-secret-at-least-32-characters', $secret) | Set-Content .env
$rng.Dispose()
docker compose up --build
```

Open <http://localhost:5173>. You should see the StockCheck sign-in page; register a local account to begin. The API readiness endpoint is <http://localhost:4000/api/v1/health>; liveness is <http://localhost:4000/health/live>.

## Useful commands

```powershell
docker compose logs -f
docker compose logs -f api
docker compose stop
docker compose down
docker compose restart api
docker compose restart client
docker compose up --build --force-recreate
docker compose exec mongo mongosh "mongodb://localhost:27017/stockcheck?replicaSet=rs0"
```

`docker compose down` preserves the database volume. `docker compose up --build` rebuilds images when Dockerfiles or dependencies change. Use `docker compose logs -f client api mongo` to follow all application services.

Backend and frontend test commands:

```powershell
docker compose exec -T api npm run test --workspace server
docker compose exec -T client npm run test --workspace client
```

Backend tests use a uniquely named temporary database and remove it when the test run completes. Frontend tests use Vitest, jsdom, and React Testing Library. `docker compose down` removes containers and the network but keeps the named database volume.

The database uses a named Docker volume (`stockcheck_mongo_data`) and survives ordinary container stops and restarts. Removing that volume permanently deletes local database data; do not run `docker compose down -v` unless you intentionally want to erase it.

## Environment

Copy `.env.example` to `.env` and replace the JWT secret with a unique local random value. Compose reads `.env`; do not commit it. The MongoDB port is not published to the Windows host. The API is reachable locally on port 4000 and the Vite development server on port 5173.

## Development

The client and API run in their containers with source mounted for hot reload. The Vite development server proxies `/api` requests to the API over the private Compose network. MongoDB runs as a single-node replica set for transactional inventory operations.

If the browser shows a blank page, check `docker compose logs --tail=100 client`. Vite must be able to write its dependency cache; this project stores that cache under `/tmp/stockcheck-vite-cache` so it does not depend on write permissions in the Windows bind-mounted source folder. After changing Vite configuration, run `docker compose restart client` and reload the page. Confirm the browser shows `/login` and the client container is healthy with `docker compose ps`.

## Authentication

- Register, login, logout, and current-user endpoints are under `/api/v1/auth`.
- Passwords are hashed with bcrypt before storage. The API never includes password hashes in user responses.
- The JWT is stored in an HttpOnly, SameSite=Lax cookie and expires after two hours. Production cookies are Secure.
- Logout requires the browser-readable CSRF cookie to be echoed in the `X-CSRF-Token` header. All unsafe requests must include the configured frontend `Origin`.
- Login and registration are limited to 10 attempts per IP in a 15-minute window. The in-memory limiter is suitable for the current single API container; a shared store is needed before running multiple API replicas.

## Architecture

The API supports product and category create, read, update, and archive workflows, transactional stock movements, and user-scoped dashboard analytics. The frontend includes account registration, sign-in, protected navigation, a responsive product catalog, category management, product details, stock workflows, ledger history, dashboard charts, and CSV exports.

```mermaid
flowchart LR
  Browser[React + Vite<br/>React Router · TanStack Query<br/>RHF + Zod · Recharts] -->|same-origin /api proxy| API[Express REST API<br/>/api/v1]
  API --> Auth[JWT cookie auth<br/>ownership + validation]
  API --> Services[Catalog · Stock ledger<br/>Dashboard aggregations]
  Services --> Models[Mongoose models]
  Models --> Mongo[(MongoDB replica set<br/>named persistent volume)]
```

The browser talks to Vite, which proxies API requests over the private Compose network. Express authenticates and validates each request; service functions apply ownership and inventory rules before Mongoose persists data. Stock and its movement ledger row are committed together using a MongoDB transaction.

## Catalog API

All catalog endpoints require the authentication cookie. Product/category responses use the standard `{ "data": ... }` envelope. List endpoints return a `pagination` object with `page`, `limit`, `total`, and `pages`.

- `GET /api/v1/products` — search (`search`), filter (`categoryId`, `stockStatus`, `status`), sort (`sortBy`, `sortOrder`), and paginate (`page`, `limit`).
- `POST /api/v1/products` — create a product with zero initial stock.
- `GET /api/v1/products/:id` and `PATCH /api/v1/products/:id` — view or edit catalog fields. `currentStock` is rejected.
- `POST /api/v1/products/:id/archive` — archive without deleting movement history.
- `GET /api/v1/categories`, `POST /api/v1/categories`, `GET /api/v1/categories/:id`, `PATCH /api/v1/categories/:id`, `POST /api/v1/categories/:id/archive` — manage user-owned categories.

## Stock movements

- `POST /api/v1/products/:id/movements` accepts `receive`, `issue`, or `adjustment` with a quantity and optional note.
- Receive and issue quantities are positive safe integers. Adjustments are signed deltas: positive adds units and negative removes units. Zero adjustments are rejected.
- Issues and negative adjustments cannot reduce stock below zero. Archived products cannot receive stock operations.
- Each operation updates the product and appends a snapshot movement row in the same MongoDB transaction. The local single-node replica set is required for transaction support.
- `GET /api/v1/products/:id/movements` returns the user's movement history newest-first with `page`/`limit` pagination and optional ISO `from`/`to` date filters. History remains available after product archival.

## Dashboard API

`GET /api/v1/dashboard?days=30` returns user-scoped inventory intelligence. `days` accepts 7, 30, or 90 calendar days and defaults to 30.

- Summary metrics include active product count, units on hand, low-stock count, out-of-stock count, and inventory valuation (`currentStock × costPrice`). Low-stock excludes zero-stock products; zero-stock is counted separately.
- Category distribution includes active products grouped by their category, including archived category names where applicable and an `Uncategorized` group.
- Movement trends show actual daily receive units, issue units, signed adjustment deltas, movement counts, and net unit change. Empty calendar days are returned as zero so chart intervals stay continuous.
- Reorder recommendations include active products at/below their reorder threshold and below target stock. The suggested quantity is `targetStock − currentStock`; at most 10 are returned with the total matching count.
- Fast-moving indicators rank active products by observed units issued in the selected period when at least 3 issue movements exist. This is historical volume, not a forecast.
- Recent movement activity comes from persisted ledger entries and includes archived product history.

## Frontend authentication

- `/register` and `/login` provide validated account forms backed by the API authentication endpoints.
- The client checks the current session through `/api/v1/auth/me`; authenticated routes redirect signed-out users to sign-in and preserve the requested route after login.
- The API client sends credentialed same-origin requests, reads the CSRF cookie only to add the logout/state-change header, and normalizes API errors for forms and pages.
- The app shell provides responsive navigation for dashboard, products, categories, and stock movements.
- Product and movement tables use server-side filtering, sorting, and pagination where supported by the API. The movement browser selects one product at a time because the current API exposes movement history per product.
- Stock adjustments use signed deltas. Product forms intentionally omit current stock; receiving, issuing, and adjustments always use the transactional ledger endpoint.
- Dashboard visualizations use persisted API aggregates. Reorder suggestions are `targetStock − currentStock`, and fast-moving indicators summarize recorded issues rather than forecasts.
- CSV exports include the currently loaded product or movement page and neutralize spreadsheet formula prefixes.

## Demo walkthrough

1. Register a local account and sign in. User-owned records are isolated by the API.
2. Add a category, then create a product. New products begin with zero on-hand stock.
3. Open the product and receive a quantity with a note. Check the resulting stock and its ledger entry.
4. Issue some units, then try issuing more than are available to see the server reject the operation without changing stock.
5. Use a signed adjustment for a count correction, and review the previous and resulting quantities in the movement history.
6. Return to the dashboard to inspect real inventory totals, category value, movement trends, and any reorder recommendations.
7. Search/filter the catalog, browse movement pages or date ranges, and export the currently displayed rows as CSV.

## Verification and release notes

Verified in the local Docker environment on 2026-12-14:

- Backend: 5 Vitest files, 34 tests passed. Tests use isolated temporary MongoDB databases.
- Frontend: 2 Vitest files, 9 tests passed.
- Frontend production build completed successfully.
- Docker builds use the committed npm lockfile with `npm ci`; the installed client and server dependency trees report zero known npm advisories.
- Development ports bind to host loopback (`127.0.0.1`) and MongoDB is only reachable on the private Compose network.
- API and frontend health checks returned healthy; the MongoDB replica set reported its member as `PRIMARY`.
- The frontend test coverage includes authentication and catalog filtering/movement pagination interactions. The main flows should still be reviewed manually in a browser before a public demo.

### Known limitations

- Movement history is selected one product at a time because no global movement-list endpoint is available.
- Monetary display currently uses USD because products do not store a currency.
- The UI exports the currently displayed page; CSV import is not implemented.
- Fast-moving status is based on observed issue history and is not a forecast.
- Authentication rate limiting is in memory and is intended for the single API container used by this MVP.
- Vite may log a development hot-reload WebSocket warning in some browser proxies; the page can still render and API requests use the HTTP proxy.
- The production client bundle exceeds Vite’s default 500 kB advisory threshold. The build succeeds; code splitting is a future optimization.

### Screenshot capture

Capture screenshots from the running app after registering and entering your own demonstration data. Recommended views are the dashboard, filtered product list, product detail with stock history, and the stock-adjustment form. Do not include real business or customer data in submission screenshots.
