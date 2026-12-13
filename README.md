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

Open <http://localhost:5173>. The page should show the API health and MongoDB connection state. The API readiness endpoint is <http://localhost:4000/api/v1/health>; liveness is <http://localhost:4000/health/live>.

## Useful commands

```powershell
docker compose logs -f
docker compose logs -f api
docker compose stop
docker compose down
docker compose restart api
docker compose up --build --force-recreate
docker compose exec mongo mongosh "mongodb://localhost:27017/stockcheck?replicaSet=rs0"
```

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

## Authentication

- Register, login, logout, and current-user endpoints are under `/api/v1/auth`.
- Passwords are hashed with bcrypt before storage. The API never includes password hashes in user responses.
- The JWT is stored in an HttpOnly, SameSite=Lax cookie and expires after two hours. Production cookies are Secure.
- Logout requires the browser-readable CSRF cookie to be echoed in the `X-CSRF-Token` header. All unsafe requests must include the configured frontend `Origin`.
- Login and registration are limited to 10 attempts per IP in a 15-minute window. The in-memory limiter is suitable for the current single API container; a shared store is needed before running multiple API replicas.

## Architecture

See the project phase plan for the full architecture and phase acceptance gates. The API supports product and category create, read, update, and archive workflows, transactional stock movements, and user-scoped dashboard analytics. The frontend includes account registration, sign-in, protected navigation, a responsive product catalog, category management, product details, stock workflows, ledger history, dashboard charts, and CSV exports.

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
- CSV exports include the currently loaded page (up to 100 movement rows) and neutralize spreadsheet formula prefixes.
