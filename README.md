# StockCheck

StockCheck is a Docker-first inventory management and stock intelligence application for small businesses. It uses a React/Vite client, an Express API, and MongoDB. Features are delivered in reviewable phases. The current implementation includes service health checks, database models and indexes, and user registration, login, logout, and current-user authentication endpoints.

## Requirements

- Docker Desktop with Linux containers enabled
- Docker Compose v2
- Git (for source control)

Node.js and MongoDB do not need to be installed on Windows for the Docker workflow.

## Start locally

In PowerShell, from the repository folder:

```powershell
Copy-Item .env.example .env
$secret = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(48))
(Get-Content .env -Raw).Replace('replace-with-a-random-secret-at-least-32-characters', $secret) | Set-Content .env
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

Backend tests use a uniquely named temporary database and remove it when the test run completes. Frontend tests will be added with the UI phases. `docker compose down` removes containers and the network but keeps the named database volume.

The database uses a named Docker volume (`stockcheck_mongo_data`) and survives ordinary container stops and restarts. Removing that volume permanently deletes local database data; do not run `docker compose down -v` unless you intentionally want to erase it.

## Environment

Copy `.env.example` to `.env` and replace the JWT secret with a unique local random value. Compose reads `.env`; do not commit it. The MongoDB port is not published to the Windows host. The API is reachable locally on port 4000 and the Vite development server on port 5173.

## Development

The client and API run in their containers with source mounted for hot reload. The Vite development server proxies `/api` requests to the API over the private Compose network. MongoDB runs as a single-node replica set for transactional inventory operations.

## Authentication

- Register, login, logout, and current-user endpoints are under `/api/v1/auth`.
- Passwords are hashed with bcrypt before storage. The API never includes password hashes in user responses.
- The JWT is stored in an HttpOnly, SameSite=Lax cookie and expires after two hours. Production cookies are Secure.
- The browser-readable CSRF cookie must be echoed in the `X-CSRF-Token` header for authenticated state-changing requests. Unsafe requests must also include the configured frontend `Origin`.
- Login and registration are limited to 10 attempts per IP in a 15-minute window. The in-memory limiter is suitable for the current single API container; a shared store is needed before running multiple API replicas.

## Architecture

See the project phase plan for the full architecture and phase acceptance gates. Product management and stock movement workflows are still pending their approved phases.
