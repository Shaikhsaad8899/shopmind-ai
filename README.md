# ShopMind AI

A secure AI-powered e-commerce platform built using modern
full-stack technologies and a microservice architecture.

## Technology Stack

- Frontend: Next.js, React, TypeScript, Tailwind CSS
- Backend: Node.js, Express.js, TypeScript
- Database: MongoDB, Mongoose
- Caching: Redis
- AI Service: Python, FastAPI
- Planned AI Capabilities: LLM, RAG, AI Agents and Guardrails
- Infrastructure: Docker
- Package Management: pnpm Workspaces
- CI/CD: GitHub Actions
- Version Control: Git

## Project Structure

- `apps/storefront` - Customer-facing e-commerce application
- `apps/admin` - Admin dashboard
- `services/api` - Business backend
- `services/ai-service` - Python AI microservice
- `packages` - Shared libraries
- `infrastructure` - Infrastructure configuration
- `docs` - Project documentation

## Architecture

The Express API manages business operations and communicates
with MongoDB, Redis and the Python AI microservice.

MongoDB is the primary database and source of truth.
Redis provides an optional caching layer.

The API remains operational in degraded mode when Redis
is unavailable and automatically attempts reconnection.

The Python AI microservice communicates with the backend
through authenticated HTTP requests.

## Development Ports

| Service | Port |
|---|---:|
| Storefront | 3000 |
| Admin | 3001 |
| Express API | 4000 |
| Python AI Service | 8000 |
| MongoDB | 27017 |
| Redis | 6379 |

## Prerequisites

- Node.js 26.x
- pnpm 12.23.0
- Python 3.12
- Docker
- Git

## Development

Install dependencies:

```bash
pnpm install
```

Start existing local database containers:

```bash
docker start shopmind-mongodb shopmind-redis
```

Configure service environment variables using the
corresponding `.env.example` files.

Start JavaScript applications:

```bash
pnpm dev
```

Start individual applications:

```bash
pnpm --filter storefront dev
pnpm --filter admin dev
pnpm --filter api dev
```

For detailed service configuration, see:

- [Express API Documentation](services/api/README.md)
- [Python AI Service Documentation](services/ai-service/README.md)

## Project Validation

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

Run Redis integration tests:

```bash
pnpm --filter api test:integration
```

Redis integration tests require a running Redis instance.

## AI Security Objectives

- Domain-restricted AI assistant
- Prompt injection protection
- Role-based access control
- Authorized tool execution
- Validated AI inputs and outputs
- AI activity auditing
- Restricted access to customer and business data

These objectives guide future AI feature development.

## Git Branching Strategy

- `master` - Stable releases
- `dev` - Development integration
- `sprint/*` - Sprint development
- `feature/*` - Individual features
- `bugfix/*` - Bug fixes
- `hotfix/*` - Critical fixes

## Project Status

Sprint 1 - Development foundation in progress.

### Implemented Foundation

- Monorepo development environment
- Express API foundation
- MongoDB connectivity
- Redis caching and automatic recovery
- Python FastAPI microservice foundation
- Authenticated API-to-AI health communication
- Automated testing
- GitHub Actions CI and mock CD workflows

## Version

0.0.1