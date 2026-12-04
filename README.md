# ShopMind AI

A secure AI-powered e-commerce platform built using modern
full-stack technologies and a microservice architecture.

ShopMind AI aims to combine traditional e-commerce functionality
with intelligent product discovery, AI-powered assistance,
secure automation, and personalized shopping experiences.

## Technology Stack

| Layer | Technology |
| --- | --- |
| Frontend | Next.js, React, TypeScript, Tailwind CSS |
| Backend | Node.js, Express.js, TypeScript |
| Database | MongoDB, Mongoose |
| Caching | Redis |
| AI Service | Python, FastAPI |
| Planned AI Capabilities | LLM, RAG, AI Agents, Guardrails |
| Infrastructure | Docker, Docker Compose |
| Package Management | pnpm Workspaces |
| CI/CD | GitHub Actions |
| Version Control | Git |

## Project Structure

```text
shopmind-ai/
├── .github/
│   └── workflows/
├── apps/
│   ├── storefront/
│   └── admin/
├── services/
│   ├── api/
│   └── ai-service/
├── packages/
├── infrastructure/
├── docs/
│   └── infrastructure.md
├── .editorconfig
├── .gitattributes
├── .gitignore
├── .nvmrc
├── compose.yaml
├── package.json
├── pnpm-lock.yaml
├── pnpm-workspace.yaml
└── README.md
```

| Directory | Description |
| --- | --- |
| `apps/storefront` | Customer-facing e-commerce application |
| `apps/admin` | Administration dashboard |
| `services/api` | Central business backend |
| `services/ai-service` | Python AI microservice |
| `packages` | Shared libraries and reusable packages |
| `infrastructure` | Infrastructure configuration |
| `docs` | Project documentation |
| `.github/workflows` | CI/CD automation |

## Architecture

ShopMind AI follows a monorepo-based microservice architecture.

```mermaid
flowchart TD
    Storefront["Storefront - Next.js"]
    Admin["Admin Dashboard - Next.js"]
    API["Express API"]
    MongoDB["MongoDB Replica Set"]
    Redis["Redis"]
    AI["Python FastAPI Service"]

    Storefront --> API
    Admin --> API
    API --> MongoDB
    API --> Redis
    API --> AI
```

The Express API manages business operations and communicates
with MongoDB, Redis, and the Python AI microservice.

MongoDB is the primary database and source of truth.

Redis provides an optional caching layer. The API remains
operational in degraded mode when Redis is unavailable and
automatically attempts reconnection.

The Express API communicates with protected Python AI service
endpoints through authenticated HTTP requests.

Future authentication, authorization, and business security
decisions will be managed centrally by the Express API.

## Development Ports

| Service | Port |
| --- | --- |
| Storefront | 3000 |
| Admin Dashboard | 3001 |
| Express API | 4000 |
| Python AI Service | 8000 |
| MongoDB | 27017 |
| Redis | 6379 |

## Prerequisites

Ensure the following tools are installed:

- Node.js 26.x
- pnpm 12.23.0
- Python 3.12
- Docker
- Docker Compose
- Git

Verify the installed tools:

```bash
node --version
pnpm --version
python --version
docker --version
docker compose version
git --version
```

## Infrastructure Setup

ShopMind AI uses Docker Compose to provide a consistent
infrastructure environment for local development and CI.

### Infrastructure Services

| Service | Version | Port |
| --- | --- | --- |
| MongoDB Replica Set | 8.0 | 27017 |
| Redis | 7 Alpine | 6379 |
| MongoDB Initializer | 8.0 | N/A |

MongoDB runs as a single-node replica set named `rs0`
to support multi-document transactions.

Redis uses persistent storage with append-only persistence.

Both database services are bound to localhost for local
development.

### Start Infrastructure

Run the following commands from the repository root:

```bash
docker compose config --quiet
docker compose up -d
docker compose ps -a
```

Ensure that:

- MongoDB is healthy.
- Redis is healthy.
- The MongoDB initialization container has exited with code `0`.

### Persistent Storage

| Volume | Purpose |
| --- | --- |
| `shopmind-mongo-rs-data` | MongoDB database storage |
| `shopmind-redis-data` | Redis persistent storage |

Named Docker volumes preserve database data when containers
are stopped or recreated.

### Environment Configuration

Create the required service environment files using their
corresponding `.env.example` files.

Configure `services/api/.env` with the following database
connection values:

```env
MONGODB_URI=mongodb://127.0.0.1:27017/shopmind_ai?replicaSet=rs0&directConnection=true
REDIS_URL=redis://127.0.0.1:6379
```

Preserve all other required environment variables.

Never commit `.env` files containing credentials, API keys,
or other sensitive configuration.

### Infrastructure Health Verification

Verify the MongoDB replica set:

```bash
docker compose exec mongodb mongosh --quiet --eval 'db.hello()'
```

Expected properties:

- `setName: rs0`
- `isWritablePrimary: true`

Verify Redis connectivity:

```bash
docker compose exec redis redis-cli ping
```

Expected response:

```text
PONG
```

### Infrastructure Commands

| Command | Description |
| --- | --- |
| `docker compose up -d` | Start infrastructure |
| `docker compose stop` | Stop infrastructure |
| `docker compose ps -a` | View container status |
| `docker compose restart mongodb redis` | Restart database services |
| `docker compose logs -f` | View infrastructure logs |
| `docker compose down` | Remove containers while preserving named volumes |

> **Warning:** Do not use `docker compose down --volumes`
> unless permanent deletion of local database data is intended.

## Local Development

### Install JavaScript Dependencies

Run from the repository root:

```bash
pnpm install --frozen-lockfile
```

### Start All JavaScript Applications

```bash
pnpm dev
```

### Start Storefront

```bash
pnpm --filter storefront dev
```

Application URL:

```text
http://localhost:3000
```

### Start Admin Dashboard

```bash
pnpm --filter admin dev
```

Application URL:

```text
http://localhost:3001
```

### Start Express API

```bash
pnpm --filter api dev
```

Application URL:

```text
http://localhost:4000
```

### Start Python AI Service

Navigate to the Python service directory:

```bash
cd services/ai-service
```

Create a virtual environment if one does not already exist:

```bash
python -m venv .venv
```

Activate the virtual environment on Windows PowerShell:

```powershell
.\.venv\Scripts\Activate.ps1
```

For Linux or macOS:

```bash
source .venv/bin/activate
```

Install Python dependencies:

```bash
python -m pip install -r requirements.txt
```

Configure the service environment using `.env.example`.

Start the FastAPI development server:

```bash
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

Application URL:

```text
http://localhost:8000
```

Interactive API documentation:

```text
http://localhost:8000/docs
```

## API Health Endpoints

### Express API

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/api/v1/health` | API health status |
| GET | `/api/v1/health/ready` | Database and cache readiness |
| GET | `/api/v1/health/ai` | AI service connectivity |

### Python AI Service

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/` | Root service endpoint |
| GET | `/api/v1/health` | Service health status |
| GET | `/api/v1/health/live` | Liveness status |
| GET | `/api/v1/health/ready` | Readiness status |
| GET | `/api/v1/internal/ping` | Protected internal connectivity |

The internal ping endpoint requires a valid internal API key.

## Project Validation

Run individual monorepo validation commands:

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Run the combined validation pipeline:

```bash
pnpm validate
```

## API Testing

### Validate Test TypeScript

```bash
pnpm --filter api typecheck:test
```

### Unit Tests

```bash
pnpm --filter api test:unit
```

### Integration Tests

```bash
pnpm --filter api test:integration
```

### Redis Smoke Tests

```bash
pnpm --filter api test:smoke
```

Integration and smoke tests require the relevant infrastructure
services to be running.

### Test Database Configuration

The test environment uses separate logical databases.

| Service | Development | Testing |
| --- | --- | --- |
| MongoDB | `shopmind_ai` | `shopmind_ai_test` |
| Redis | Database 0 | Database 15 |

Optional test environment overrides:

```env
TEST_MONGODB_URI=mongodb://127.0.0.1:27017/shopmind_ai_test?replicaSet=rs0&directConnection=true
TEST_REDIS_URL=redis://127.0.0.1:6379/15
```

MongoDB transaction commit and rollback behavior has been
verified manually using MongoDB and Mongoose.

Permanent automated MongoDB transaction tests are planned
as part of authentication integration testing.

## Python AI Service Validation

Run the following commands from `services/ai-service`
with the virtual environment activated.

### Dependency Validation

```bash
python -m pip check
```

### Ruff Linting

```bash
python -m ruff check .
```

### Ruff Formatting

```bash
python -m ruff format --check .
```

### Automated Tests

```bash
python -m pytest
```

## CI/CD Pipeline

ShopMind AI uses GitHub Actions for automated validation
and mock deployment workflows.

### Node.js Continuous Integration

The Node.js CI workflow is configured to perform:

1. Source code checkout.
2. Node.js and pnpm setup.
3. Frozen dependency installation.
4. Docker Compose configuration validation.
5. MongoDB and Redis infrastructure startup.
6. Infrastructure readiness verification.
7. MongoDB replica set initialization verification.
8. ESLint validation.
9. TypeScript validation.
10. Automated unit and integration tests.
11. Application builds.
12. Infrastructure diagnostics on failure.
13. Infrastructure cleanup.

### Python Continuous Integration

The Python CI workflow performs:

1. Python environment setup.
2. Dependency installation.
3. Dependency validation.
4. Ruff linting.
5. Ruff formatting validation.
6. Automated Python tests.

### Continuous Deployment

| Branch | Environment | Deployment |
| --- | --- | --- |
| `dev` | Development | Mock |
| `master` | Production | Mock |

Both Node.js and Python CI jobs must succeed before
the corresponding mock deployment workflow can execute.

Actual production deployment is planned for a future sprint.

## Cross-Platform Development

The repository uses `.gitattributes` and `.editorconfig`
to maintain consistent formatting across operating systems.

- Python source files use LF line endings.
- JavaScript and TypeScript files use LF line endings.
- Configuration and documentation files use LF line endings.
- Windows-specific scripts use CRLF line endings.

These conventions help maintain compatibility between
Windows development environments and Linux CI runners.

## Security Objectives

ShopMind AI is designed with security as a core architectural
requirement.

Planned application security capabilities include:

- Secure authentication and authorization.
- Role-based access control.
- Secure password hashing.
- Access and refresh token management.
- Session management and revocation.
- Request validation.
- Rate limiting.
- Security event auditing.
- Secure environment configuration.

These capabilities will be implemented progressively
through the project development roadmap.

## AI Security Objectives

The planned AI security architecture includes:

- Domain-restricted AI assistant.
- Prompt injection protection.
- Role-based access control.
- Authorized tool execution.
- Validated AI inputs and outputs.
- AI activity auditing.
- Restricted access to customer and business data.
- Controlled access to backend business operations.

These objectives guide future AI feature development.

## Git Branching Strategy

| Branch | Purpose |
| --- | --- |
| `master` | Stable releases |
| `dev` | Development integration |
| `sprint/*` | Sprint development |
| `feature/*` | Individual features |
| `bugfix/*` | Bug fixes |
| `hotfix/*` | Critical fixes |
| `chore/*` | Infrastructure and maintenance |

Development changes should be implemented in dedicated
branches and integrated through pull requests.

## Project Documentation

| Document | Description |
| --- | --- |
| [Infrastructure Guide](docs/infrastructure.md) | Docker Compose, databases, persistence, CI, and troubleshooting |
| [Express API Documentation](services/api/README.md) | Backend configuration and development |
| [Python AI Service Documentation](services/ai-service/README.md) | AI microservice configuration and development |

## Production Limitations

The current infrastructure is intended for local development
and disposable CI environments.

It is not a production-ready deployment.

The single-node MongoDB replica set supports transactions
but does not provide high availability or automatic failover.

Production infrastructure requires additional capabilities:

- Database authentication and authorization.
- TLS-encrypted connections.
- Secure secret management.
- Network isolation.
- High-availability database architecture.
- Automated backups and recovery testing.
- Monitoring and alerting.
- Resource limits and capacity planning.
- Production deployment automation.

## Project Status

### Sprint 1 - Development Foundation

Status: Completed.

Implemented foundation:

- Monorepo development environment.
- Next.js storefront foundation.
- Next.js administration dashboard foundation.
- Express API foundation.
- MongoDB connectivity.
- Redis caching and automatic recovery.
- Python FastAPI microservice foundation.
- Authenticated API-to-AI health communication.
- Automated testing.
- GitHub Actions CI and mock CD workflows.

### Sprint 2 - Authentication and Authorization

Status: Completed.

Current infrastructure preparation:

- Docker Compose infrastructure standardization.
- MongoDB single-node replica set.
- Redis persistent storage.
- Automated replica set initialization.
- Container health checks.
- Persistent Docker volumes.
- Dedicated Docker networking.
- MongoDB transaction verification.
- Cross-platform line-ending configuration.
- CI infrastructure configuration.

Implemented authentication:

- User management foundation.
- Customer authentication.
- Administrator authentication.
- Role-based authorization.
- Secure password hashing.
- Access and refresh token management.
- Authentication session management.
- Authentication security controls.
- Automated authentication testing.

### Sprint 3 - Storefront and Admin Authentication

- Storefront registration and sign-in at `/register` and `/login`. Account details are at `/account`.
- Admin sign-in at `/login` and the authenticated admin dashboard at `/dashboard`.
- Both apps restore sessions after reload, refresh access when needed, and support signing out of one or all sessions.

Use `http://localhost:3000` for the storefront and `http://localhost:3001` for admin. Both apps default to `http://localhost:4000` for the API. To override it, set `NEXT_PUBLIC_API_URL` to the API origin in each app before starting or building Next.js. Set the API's `STOREFRONT_URL` and `ADMIN_URL` to the exact browser origins. Use the same hostname convention locally and HTTPS origins on the same site for deployment so browsers can send the API's session cookies.

## Version

0.0.1
