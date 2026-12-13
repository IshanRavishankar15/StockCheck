# StockCheck

StockCheck is an inventory management and stock intelligence application for small businesses. Built with React, Express, and MongoDB, it helps users manage products and categories, record stock movements, monitor inventory levels, and review actionable insights.

Features have been developed in reviewable phases, with an emphasis on data integrity, user-scoped access, transactional stock updates, automated tests, and a reproducible Docker Compose development environment.

## 2. Features and Functionality

### Authentication and user access

- User registration, login, logout, and current-user session lookup.
- Passwords are hashed with bcrypt before storage.
- JWT authentication uses an HttpOnly, SameSite=Lax cookie with a two-hour expiry. Production cookies are Secure.
- Protected frontend routes and user-scoped API queries.
- Logout uses a CSRF cookie echoed in the `X-CSRF-Token` header; unsafe requests must include the configured frontend `Origin`.
- Login and registration are limited to 10 attempts per IP in a 15-minute window.

### Product and category management

- Create, view, update, search, filter, sort, paginate, and archive products.
- Create, view, update, and archive user-owned categories.
- Product details include SKU, category, supplier, unit, cost price, stock thresholds, and target stock.
- SKU uniqueness is scoped to each user's inventory.
- Product catalog editing cannot silently change `currentStock`.
- Archiving a product preserves its stock movement history.

### Stock management and audit history

- Receive stock, issue stock, and record signed stock adjustments.
- Validate quantities and prevent issues or negative adjustments from reducing stock below zero.
- Record movement notes, timestamps, previous and resulting quantities, and user attribution.
- Update product stock and append its movement record in the same MongoDB transaction.
- Browse a product's movement history newest-first, with pagination and optional date filters.
- Archived products retain their historical movement records.

### Dashboard and inventory intelligence

- Active product count, units on hand, low-stock count, and out-of-stock count.
- Inventory valuation calculated from `currentStock × costPrice`.
- Category distribution and inventory movement trends.
- Recent stock movement activity.
- Reorder recommendations for products at or below their reorder threshold and below target stock. Suggested quantity is `targetStock − currentStock`.
- Fast-moving product indicators based on observed units issued during the selected period. These are historical indicators, not forecasts.

### Search, exports, and user experience

- Server-side product search, filtering, sorting, and pagination.
- Date-filtered movement history.
- CSV exports of the currently loaded product or movement page.
- Responsive navigation for dashboard, products, categories, and stock movements.
- Validated forms, protected navigation, normalized API errors, and dashboard charts backed by persisted data.

## 3. Technologies Used

| Area                  | Technologies                                    |
| --------------------- | ----------------------------------------------- |
| Frontend              | React, Vite, JavaScript                         |
| Styling and UI        | Tailwind CSS, Lucide React                      |
| Routing and API state | React Router, TanStack Query                    |
| Forms and validation  | React Hook Form, Zod                            |
| Charts                | Recharts                                        |
| Backend               | Node.js, Express.js                             |
| Database and ODM      | MongoDB, Mongoose                               |
| Authentication        | JWT, bcrypt, HttpOnly cookies                   |
| Testing               | Vitest, Supertest, jsdom, React Testing Library |
| Containerization      | Docker, Docker Compose                          |
| Version control       | Git, GitHub                                     |

## 4. Application Architecture

StockCheck uses a containerized MERN architecture. The React application communicates with the Express REST API through the Vite `/api` proxy. The API authenticates and validates requests, then delegates catalog, stock-ledger, and dashboard operations to service functions. Mongoose persists application data in MongoDB.

```mermaid
flowchart LR
  Browser[React + Vite<br/>React Router · TanStack Query<br/>RHF + Zod · Recharts] -->|same-origin /api proxy| API[Express REST API<br/>/api/v1]
  API --> Auth[JWT cookie auth<br/>ownership + validation]
  API --> Services[Catalog · Stock ledger<br/>Dashboard aggregations]
  Services --> Models[Mongoose models]
  Models --> Mongo[(MongoDB replica set<br/>named persistent volume)]
```

### Docker Compose services

The local development environment runs the client, API, and MongoDB through Docker Compose. MongoDB runs as a single-node replica set so transactional inventory operations can be used locally. The database is stored in a named Docker volume (`stockcheck_mongo_data`) and is not published to the Windows host.

### Data integrity

Stock operations are handled by the backend. Each operation updates the product and appends a snapshot movement record in one MongoDB transaction. The local replica set is required for transaction support. This prevents a successful stock update from being separated from its corresponding ledger entry.

### API overview

All catalog endpoints require the authentication cookie. Product and category responses use a `{ "data": ... }` envelope. List endpoints return pagination metadata.

| Method      | Endpoint                         | Purpose                                     |
| ----------- | -------------------------------- | ------------------------------------------- |
| GET         | `/api/v1/products`               | Search, filter, sort, and paginate products |
| POST        | `/api/v1/products`               | Create a product with zero initial stock    |
| GET / PATCH | `/api/v1/products/:id`           | View or edit catalog fields                 |
| POST        | `/api/v1/products/:id/archive`   | Archive a product while preserving history  |
| GET / POST  | `/api/v1/categories`             | List or create categories                   |
| GET / PATCH | `/api/v1/categories/:id`         | View or edit a category                     |
| POST        | `/api/v1/categories/:id/archive` | Archive a category                          |
| POST        | `/api/v1/products/:id/movements` | Receive, issue, or adjust stock             |
| GET         | `/api/v1/products/:id/movements` | View a product's movement history           |
| GET         | `/api/v1/dashboard?days=30`      | Retrieve inventory dashboard data           |

### Stock movement rules

- `POST /api/v1/products/:id/movements` accepts `receive`, `issue`, or `adjustment`, with a quantity and optional note.
- Receive and issue quantities must be positive safe integers.
- Adjustments are signed deltas: positive adds units and negative removes units. Zero adjustments are rejected.
- Issues and negative adjustments cannot reduce stock below zero.
- Archived products cannot receive stock operations.
- Each operation updates the product and appends a snapshot movement row in the same MongoDB transaction.
- Movement history is returned newest-first, with pagination and optional ISO `from`/`to` date filters.

### Dashboard calculations

`GET /api/v1/dashboard?days=30` returns user-scoped inventory data. The `days` parameter accepts 7, 30, or 90 calendar days and defaults to 30.

- Low-stock excludes zero-stock products; zero-stock is counted separately.
- Category distribution includes active products grouped by category, including archived category names where applicable and an `Uncategorized` group.
- Movement trends use actual daily receive units, issue units, signed adjustment deltas, movement counts, and net unit change. Empty calendar days are returned as zero.
- Reorder recommendations use `targetStock − currentStock`; at most 10 are returned with the total matching count.
- Fast-moving indicators rank active products by observed units issued in the selected period when at least three issue movements exist. This is historical volume, not a forecast.
- Recent movement activity comes from persisted ledger entries and includes archived product history.

## 5. Setup and Installation

### Requirements

- Docker Desktop with Linux containers enabled.
- Docker Compose v2.
- Git (for source control).

Node.js and MongoDB do not need to be installed on Windows for the Docker workflow.

### Clone the repository

```powershell
git clone <your-public-repository-url>
cd stockcheck
```

### Configure environment variables

Copy the example environment file and generate a unique local JWT secret:

```powershell
Copy-Item .env.example .env

$bytes = New-Object byte[] 48
$rng = [Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($bytes)
$secret = [Convert]::ToBase64String($bytes)
(Get-Content .env -Raw).Replace('replace-with-a-random-secret-at-least-32-characters', $secret) | Set-Content .env
$rng.Dispose()
```

Compose reads `.env`; do not commit it. Replace any other example values that the environment file identifies as requiring local configuration.

## 6. Instructions to Run the Application

From the repository folder, run:

```powershell
docker compose up --build
```

Open **http://localhost:5173**. You should see the StockCheck sign-in page; register a local account to begin.

The API readiness endpoint is **http://localhost:4000/api/v1/health**. The liveness endpoint is **http://localhost:4000/health/live**.

### Useful Docker Compose commands

```powershell
# View running containers
docker compose ps

# Follow all service logs
docker compose logs -f

# Follow API logs
docker compose logs -f api

# Stop services
docker compose stop

# Stop and remove containers/network (database volume is preserved)
docker compose down

# Restart services
docker compose restart api
docker compose restart client

# Rebuild and recreate services
docker compose up --build --force-recreate

# Open MongoDB shell
docker compose exec mongo mongosh "mongodb://localhost:27017/stockcheck?replicaSet=rs0"
```

`docker compose down` preserves the database volume. Removing that volume permanently deletes local database data; do not run `docker compose down -v` unless you intentionally want to erase it.

### Running tests

```powershell
# Backend tests
docker compose exec -T api npm run test --workspace server

# Frontend tests
docker compose exec -T client npm run test --workspace client
```

Backend tests use a uniquely named temporary database and remove it when the test run completes. Frontend tests use Vitest, jsdom, and React Testing Library.

### Development notes

The client and API run in containers with source mounted for hot reload. The Vite development server proxies `/api` requests to the API over the private Compose network.

If the browser shows a blank page, check:

```powershell
docker compose logs --tail=100 client
```

Vite must be able to write its dependency cache. This project stores that cache under `/tmp/stockcheck-vite-cache` so it does not depend on write permissions in the Windows bind-mounted source folder. After changing Vite configuration, run `docker compose restart client` and reload the page. Confirm the browser shows `/login` and the client container is healthy with `docker compose ps`.

## 7. Screenshots and Demonstration

![Login Page](demo-screenshots/stockcheck-login.png)

![Dashboard](demo-screenshots/stockcheck-dashboard.png)

![Products](demo-screenshots/stockcheck-products.png)

![Categories](demo-screenshots/stockcheck-categories.png)

![Stock Movements](demo-screenshots/stockcheck-stock-movements.png)

## 8. AI Development Experience – Using Code0

Code0 was used during development to explore the codebase, understand feature relationships, and investigate a potential issue. Code0 used **GitHub Copilot** as its underlying AI model.

My overall experience was mostly positive. The **Code Graph** was especially useful for visualising the project structure and relationships between components, making the codebase easier to navigate.

I also explored the **Functions** tab, which displayed feature-flow diagrams when it worked. However, it sometimes opened Git Tree instead, and the diagrams lacked accompanying descriptions. I also encountered this Windows error:

`Could not start GitHub Copilot CLI at C:\Users\AppData\Roaming\npm\copilot.cmd: UnsupportedWindowsCommandValue`

These are observations from my development session, not claims that every user will encounter the same issues. Overall, Code Graph was valuable; clearer feature explanations, more reliable navigation, and better progress feedback would improve Code0 further.

## 9. Code0 Activities and Engineering Workflows

The activities below separate workflows I actually explored from additional Code0 capabilities identified as useful for review. The latter should only be described as completed if they are run and verified.

**I. Codebase and architecture exploration — Code Graph (explored)**

Used the visual graph to understand the project structure and relationships between files and components. This was one of the most useful Code0 features during development.

**II. Feature-flow exploration — Functions (attempted)**

The Functions tab was useful when it opened successfully. It displayed a flow diagram for individual features, showing the related components and how they were connected. However, clicking the Functions tab sometimes redirected me to the Git Tree tab instead. When I was able to access the feature diagrams, they did not include any accompanying descriptions or explanations, and I encountered the following error while using the feature:

`Could not start GitHub Copilot CLI at C:\Users\AppData\Roaming\npm\copilot.cmd: UnsupportedWindowsCommandValue`

As a result, although the diagrams were helpful for getting a visual overview of feature relationships, inconsistent navigation, missing explanations, and the CLI error limited how effectively I could use the Functions feature.

**III. AI-assisted bug investigation — Bug-fixing workflow (attempted)**

During development, I used Code0's bug-fixing workflow to investigate a potential issue. After analysing it, Code0 proposed a minimal plan and asked for my approval before proceeding with the necessary changes and verification. I approved the plan, expecting Code0 to execute the proposed TASKS and verify the outcome.

However, after approval, the process took considerably longer than expected, with little clarity on the progress being made. It also seemed that I had to manually initiate individual TASKS rather than having the approved plan execute seamlessly from start to finish. This made the debugging experience somewhat frustrating, as I expected a more continuous, automated workflow with clearer progress updates.

While the proposed approach was useful, the execution and feedback process could be improved to make bug fixing more efficient and transparent.

**IV. Independent test-coverage review — Test Writer (additional workflow)**

Use Code0 to inspect the existing tests, identify untested requirements and edge cases, and suggest focused unit or integration tests. Compare its suggestions against the actual test suite and run any accepted tests before reporting coverage improvements.

**V. Targeted defect investigation — Bug Hunter (additional workflow)**

Use Bug Hunter to review a specific feature or code path for likely defects, trace the relevant execution path, and propose reproducible fixes. Validate findings with a failing test and verify the fix before treating an issue as resolved.

**VI. Security review — Security Reviewer (additional workflow)**

Review authentication, authorization and user-level data isolation, input validation, session handling, API exposure, and stock-update integrity. Treat findings as review suggestions until they are checked against the implementation and verified.

## Verification and Release Notes

Verified in the local Docker environment on 2026-12-14:

- Backend: 5 Vitest files, 34 tests passed. Tests use isolated temporary MongoDB databases.
- Frontend: 2 Vitest files, 9 tests passed.
- Frontend production build completed successfully.
- Docker builds use the committed npm lockfile with `npm ci`; the installed client and server dependency trees report zero known npm advisories.
- Development ports bind to host loopback (`127.0.0.1`) and MongoDB is only reachable on the private Compose network.
- API and frontend health checks returned healthy; the MongoDB replica set reported its member as `PRIMARY`.
- The frontend test coverage includes authentication and catalog filtering/movement pagination interactions. The main flows should still be reviewed manually in a browser before a public demo.

### Known limitations

- Movement history is viewed one product at a time; CSV import is not implemented.
- Monetary display currently uses USD, and fast-moving indicators are historical rather than forecasts.
- Rate limiting is in memory and intended for the single API container used by this MVP.
- The production client bundle exceeds Vite's 500 kB advisory threshold; code splitting remains a future optimization.
