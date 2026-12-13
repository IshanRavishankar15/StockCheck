# StockCheck

StockCheck is a Docker-first inventory management and stock intelligence application for small businesses. The project uses a React/Vite client, an Express API, and MongoDB. Inventory features are being delivered in reviewable phases; at this foundation phase the app provides service connectivity and health checks only.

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

Backend and frontend test commands (the initial project has no test files yet):

```powershell
docker compose exec -T api npm run test --workspace server
docker compose exec -T client npm run test --workspace client
```

Tests will be added with the phases that introduce testable application features. Integration tests will use an isolated test database; no test database is initialized in this foundation phase. `docker compose down` removes containers and the network but keeps the named database volume.

The database uses a named Docker volume (`stockcheck_mongo_data`) and survives ordinary container stops and restarts. Removing that volume permanently deletes local database data; do not run `docker compose down -v` unless you intentionally want to erase it.

## Environment

Copy `.env.example` to `.env` and replace the JWT secret with a unique local random value. Compose reads `.env`; do not commit it. The MongoDB port is not published to the Windows host. The API is reachable locally on port 4000 and the Vite development server on port 5173.

## Development

The client and API run in their containers with source mounted for hot reload. Source changes are visible to both services. The Vite development server proxies `/api` requests to the API over the private Compose network. MongoDB runs as a single-node replica set so later phases can use transactions.

## Architecture

See the project phase plan for the planned application architecture and phase acceptance gates. This phase intentionally does not add product, authentication, or stock-management features.
