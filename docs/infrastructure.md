# ShopMind AI — Infrastructure Guide

## 1. Overview

ShopMind AI uses Docker Compose to provide a consistent
local development and CI infrastructure environment.

The infrastructure consists of:

- MongoDB 8.0 with a single-node replica set.
- Redis 7 with persistent storage.
- Automated MongoDB replica set initialization.
- Dedicated Docker networking.
- Container health checks and restart policies.

## 2. Infrastructure Architecture

| Service | Container | Port |
| --- | --- | --- |
| MongoDB | shopmind-mongodb | 27017 |
| Redis | shopmind-redis | 6379 |
| MongoDB Initializer | shopmind-mongodb-init | N/A |

All services communicate through the `shopmind-network`
Docker network.

MongoDB and Redis ports are bound to localhost to limit
external network exposure.

## 3. Prerequisites

- Git
- Docker Desktop
- Docker Compose
- Node.js 26
- pnpm 12.23.0
- Python 3.12

Verify Docker availability:

```bash
docker --version
docker compose version
```

## 4. Start Infrastructure

Run the following commands from the repository root:

```bash
docker compose config --quiet
docker compose up -d
docker compose ps -a
```

Wait until MongoDB and Redis report a healthy status.

The MongoDB initialization container should exit
successfully with exit code 0.

## 5. MongoDB Configuration

MongoDB runs as a single-node replica set named `rs0`.

Replica set support enables:

- Multi-document transactions.
- Atomic database operations across collections.
- Future authentication session management.
- Refresh token rotation and reuse detection.

### Development Connection

```env
MONGODB_URI=mongodb://127.0.0.1:27017/shopmind_ai?replicaSet=rs0&directConnection=true
```

### Test Connection

```env
TEST_MONGODB_URI=mongodb://127.0.0.1:27017/shopmind_ai_test?replicaSet=rs0&directConnection=true
```

The direct connection option allows host-based applications
to connect without resolving the internal Docker hostname.

### Verify Replica Set

```bash
docker compose exec mongodb mongosh --quiet --eval 'db.hello()'
```

Expected properties:

- setName: rs0
- isWritablePrimary: true

## 6. Redis Configuration

Redis provides caching infrastructure and will support
future authentication security operations.

Configuration:

| Property | Value |
| --- | --- |
| Version | Redis 7 Alpine |
| Append-only persistence | Enabled |
| Append fsync | everysec |
| Memory eviction policy | noeviction |
| Development database | 0 |
| Test database | 15 |

### Development Connection

```env
REDIS_URL=redis://127.0.0.1:6379
```

### Test Connection

```env
TEST_REDIS_URL=redis://127.0.0.1:6379/15
```

### Verify Redis

```bash
docker compose exec redis redis-cli ping
```

Expected response:

```text
PONG
```

## 7. Persistent Storage

| Volume | Purpose |
| --- | --- |
| shopmind-mongo-rs-data | MongoDB database storage |
| shopmind-redis-data | Redis persistent storage |

Named volumes preserve database data when containers
are stopped or recreated.

Redis uses append-only persistence with an every-second
fsync policy. Recent writes may be lost during an
unexpected system failure.

## 8. Infrastructure Lifecycle

### Start

```bash
docker compose up -d
```

### Stop

```bash
docker compose stop
```

### Restart

```bash
docker compose restart mongodb redis
```

### View Status

```bash
docker compose ps -a
```

### View Logs

```bash
docker compose logs mongodb
docker compose logs redis
docker compose logs mongodb-init
```

### Remove Containers Without Removing Named Volumes

```bash
docker compose down
```

Do not use `docker compose down --volumes` in the local
development environment unless permanent data deletion
is explicitly intended.

## 9. Health Checks

MongoDB health checks verify that the replica set has
an available writable primary.

Redis health checks verify connectivity using PING.

MongoDB and Redis use the `unless-stopped` restart policy.

The MongoDB initialization service is a one-time,
restart-safe initialization process.

## 10. API Health Verification

After starting the Express API, verify:

```text
GET http://localhost:4000/api/v1/health
GET http://localhost:4000/api/v1/health/ready
```

The readiness endpoint reports MongoDB and Redis
availability.

## 11. Testing

Run the complete monorepo validation:

```bash
pnpm validate
```

Validate API test TypeScript:

```bash
pnpm --filter api typecheck:test
```

Run API unit tests:

```bash
pnpm --filter api test:unit
```

Run Redis integration tests:

```bash
pnpm --filter api test:integration
```

Run Redis smoke tests:

```bash
pnpm --filter api test:smoke
```

Development and test databases are logically separated.

MongoDB transaction commit and rollback behavior has
been verified manually using MongoDB and Mongoose.

Permanent automated MongoDB transaction tests will
be introduced with authentication integration testing.

## 12. Continuous Integration

GitHub Actions provisions MongoDB and Redis using
the repository Docker Compose configuration.

The CI workflow performs:

1. Dependency installation.
2. Docker Compose configuration validation.
3. Infrastructure startup.
4. MongoDB replica set initialization verification.
5. MongoDB and Redis health verification.
6. Lint and TypeScript validation.
7. Automated tests.
8. Application builds.
9. Infrastructure diagnostics on failure.
10. Infrastructure cleanup.

CI containers and volumes are disposable.

The Python AI service runs in a separate CI job.

Both CI jobs must succeed before the corresponding
mock deployment workflow can execute.

## 13. Cross-Platform Development

The repository uses `.gitattributes` and `.editorconfig`
to standardize file formatting across operating systems.

Python source files use LF line endings to remain
compatible with Ruff formatting requirements.

Windows-specific scripts use CRLF line endings.

## 14. Backup and Recovery

Database backups must be stored outside the repository
and protected from unauthorized access.

MongoDB backup procedures should include:

- Archive creation.
- Backup integrity verification.
- Restore validation.
- Periodic recovery testing.

The infrastructure migration included archive creation,
checksum verification, and a restore dry run.

A full restoration exercise has not yet been completed.

Legacy containers and volumes must not be deleted until
the migration has been fully accepted.

## 15. Troubleshooting

### MongoDB Is Not Healthy

Inspect MongoDB and initialization logs:

```bash
docker compose logs mongodb mongodb-init
```

Verify that the replica set is initialized and that
a writable primary is available.

### Redis Connection Failed

```bash
docker compose ps -a
docker compose logs redis
docker compose exec redis redis-cli ping
```

### Port Already in Use

Check whether an existing MongoDB or Redis container
is occupying ports 27017 or 6379.

Do not delete existing containers or volumes without
verifying their data and backup requirements.

### Python Formatting Failure

Verify repository line-ending attributes and run Ruff
from the Python AI service directory:

```bash
python -m ruff check .
python -m ruff format --check .
```

## 16. Production Limitations

The current infrastructure is intended for local
development and disposable CI environments.

It is not a production-ready deployment.

Production infrastructure requires:

- MongoDB authentication and authorization.
- Redis authentication and access control.
- TLS-encrypted connections.
- Secure secret management.
- Network isolation.
- High-availability database architecture.
- Automated backups and recovery testing.
- Infrastructure monitoring and alerting.
- Resource limits and capacity planning.

A single-node MongoDB replica set supports transactions
but does not provide high availability or failover.

## 17. Related Tasks

- SM-010: Redis Infrastructure and Cache Foundation.
- SM-011: Python AI Service Foundation.
- SM-012: API and AI Service Integration.
- SM-013-INFRA: Docker Compose Infrastructure.
- SM-013: Authentication and Authorization.