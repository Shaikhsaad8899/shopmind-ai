# ShopMind AI - Express API

The business backend for ShopMind AI, responsible for
application APIs, database access, caching, and communication
with the Python AI microservice.

The Express API serves as the central business layer for
the storefront and administration dashboard.

## Technology Stack

| Technology | Purpose |
| --- | --- |
| Node.js | JavaScript runtime |
| Express.js | REST API framework |
| TypeScript | Type-safe application development |
| MongoDB | Primary database |
| Mongoose | MongoDB object modeling |
| Redis | Caching and temporary data |
| Zod | Runtime validation |
| Pino | Structured logging |
| Docker Compose | Local and CI infrastructure |
| Node.js Test Runner | Automated testing |

## Project Structure

```text
services/api/
├── scripts/
│   └── cache-smoke.ts
├── src/
│   ├── config/
│   │   ├── database.ts
│   │   ├── env.ts
│   │   ├── logger.ts
│   │   └── redis.ts
│   ├── controllers/
│   ├── middleware/
│   ├── models/
│   ├── repositories/
│   ├── routes/
│   ├── services/
│   │   ├── ai.service.ts
│   │   └── cache.service.ts
│   ├── types/
│   ├── utils/
│   ├── validators/
│   ├── app.ts
│   └── server.ts
├── tests/
│   ├── integration/
│   ├── unit/
│   └── setup.ts
├── .env.example
├── package.json
├── tsconfig.json
├── tsconfig.test.json
└── README.md
```

## Architecture

```mermaid
flowchart TD
    Storefront["Storefront"]
    Admin["Admin Dashboard"]
    API["Express API"]
    MongoDB["MongoDB Replica Set"]
    Redis["Redis Cache"]
    AI["Python AI Service"]

    Storefront --> API
    Admin --> API
    API --> MongoDB
    API --> Redis
    API --> AI
```

MongoDB remains the primary database and source of truth.

Redis provides an optional caching layer.

The Python AI service provides the foundation for future
LLM, RAG, AI agent, and guardrail capabilities.

Authentication and authorization will be managed centrally
by the Express API.

## Prerequisites

- Node.js 26.x
- pnpm 12.23.0
- Docker
- Docker Compose
- Git

## Environment Configuration

Create a local `.env` file using `.env.example`.

| Variable | Description |
| --- | --- |
| `NODE_ENV` | Application environment |
| `PORT` | API port, defaults to 4000 |
| `STOREFRONT_URL` | Storefront origin |
| `ADMIN_URL` | Admin application origin |
| `MONGODB_URI` | MongoDB connection URI |
| `REDIS_URL` | Redis connection URI |
| `AI_SERVICE_URL` | Optional Python AI service origin |
| `INTERNAL_API_KEY` | Internal service authentication key |
| `AI_SERVICE_TIMEOUT_MS` | AI service request timeout |

### Local Database Configuration

```env
MONGODB_URI=mongodb://127.0.0.1:27017/shopmind_ai?replicaSet=rs0&directConnection=true
REDIS_URL=redis://127.0.0.1:6379
```

Preserve all other required environment variables.

Never commit environment files containing credentials,
API keys, or other sensitive configuration.

## Infrastructure Setup

MongoDB and Redis are managed through the repository-level
Docker Compose configuration.

Run infrastructure commands from the monorepo root.

### Start Infrastructure

```bash
docker compose config --quiet
docker compose up -d
docker compose ps -a
```

Ensure that MongoDB and Redis are healthy and the MongoDB
initialization container has exited with code `0`.

### Infrastructure Services

| Service | Container | Port |
| --- | --- | --- |
| MongoDB | shopmind-mongodb | 27017 |
| Redis | shopmind-redis | 6379 |
| MongoDB Initializer | shopmind-mongodb-init | N/A |

Both database ports are bound to localhost.

### Persistent Volumes

| Volume | Purpose |
| --- | --- |
| `shopmind-mongo-rs-data` | MongoDB database storage |
| `shopmind-redis-data` | Redis persistent storage |

Named volumes preserve database data when containers
are stopped or recreated.

## MongoDB Configuration

MongoDB 8.0 runs as a single-node replica set named `rs0`.

### Replica Set Capabilities

The replica set enables:

- Multi-document transactions.
- Atomic operations across collections.
- Future authentication session management.
- Refresh token rotation.
- Refresh token reuse detection.

The authentication features listed above are planned
capabilities and are not yet implemented.

### Development Connection

```env
MONGODB_URI=mongodb://127.0.0.1:27017/shopmind_ai?replicaSet=rs0&directConnection=true
```

The direct connection option allows applications running
on the host machine to connect without resolving the
internal Docker hostname.

### Mongoose Configuration

| Setting | Value |
| --- | --- |
| Maximum connection pool size | 10 |
| Minimum connection pool size | 0 |
| Server selection timeout | 5000 ms |
| Automatic index creation | Enabled outside production |

Production database indexes must be managed explicitly.

### Verify MongoDB

```bash
docker compose exec mongodb mongosh --quiet --eval 'db.hello()'
```

Expected properties:

- `setName: rs0`
- `isWritablePrimary: true`

### Transaction Verification

MongoDB transaction commit and rollback behavior has
been verified manually using MongoDB and Mongoose.

Permanent automated transaction integration tests are
planned as part of authentication implementation.

The current single-node replica set supports transactions
but does not provide high availability or failover.

## Redis Infrastructure Configuration

Redis runs using the Redis 7 Alpine Docker image.

| Setting | Value |
| --- | --- |
| Append-only persistence | Enabled |
| Append fsync | everysec |
| Memory eviction policy | noeviction |
| Development database | 0 |
| Test database | 15 |
| Restart policy | unless-stopped |

Redis persistence reduces the risk of data loss during
container restarts.

Recent writes may still be lost during an unexpected
system failure.

### Verify Redis Connectivity

```bash
docker compose exec redis redis-cli ping
```

Expected response:

```text
PONG
```

## Redis Responsibilities

Redis currently provides an optional, reusable caching layer.

Future use cases may include:

- Product catalog caching.
- Category caching.
- Search result caching.
- AI response caching where appropriate.
- Temporary application data.
- Authentication rate limiting.
- Security-related temporary counters.

Security-sensitive features require separate reliability
and failure-handling policies.

The existing cache service must not be used as an
authoritative security or authentication store.

MongoDB remains the primary source of truth.

## Redis Application Configuration

| Setting | Value |
| --- | --- |
| Default cache TTL | 300 seconds |
| Cache key prefix | `shopmind:cache:` |
| Connection timeout | 5000 ms per attempt |
| Cache command deadline | 1000 ms |
| Health check deadline | 2000 ms |
| Background recovery interval | 5000 ms |
| Built-in reconnection retry limit | 5 |
| Offline command queue | Disabled |

## Connection Lifecycle

1. Connect to MongoDB during API startup.
2. Start Redis connection attempts in the background.
3. Start the HTTP server without waiting for Redis.
4. Continue operating in degraded mode if Redis is unavailable.
5. Retry Redis connections using exponential backoff.
6. Initiate background recovery after retry exhaustion.
7. Resume cache operations when Redis becomes ready.
8. Stop background recovery during graceful shutdown.
9. Disconnect Redis and MongoDB.

Redis availability is not required for API startup.

MongoDB availability is required.

## Cache Service

The reusable cache service is located at:

`src/services/cache.service.ts`

### Available Operations

| Function | Purpose | Failure Fallback |
| --- | --- | --- |
| `getCache` | Retrieve cached JSON data | null |
| `setCache` | Store JSON data with TTL | false |
| `deleteCache` | Delete a cached key | false |
| `getCacheTTL` | Retrieve remaining TTL | null |

### Example Usage

```typescript
import {
  getCache,
  setCache,
  deleteCache,
  getCacheTTL,
} from "./services/cache.service.js";

const product = {
  id: "product-001",
  name: "Wireless Headphones",
  price: 2499,
};

await setCache("product:001", product, 300);

const cachedProduct =
  await getCache<typeof product>("product:001");

const ttl = await getCacheTTL("product:001");

await deleteCache("product:001");
```

The resulting Redis key is:

```text
shopmind:cache:product:001
```

### Cache Behaviour

- Cache values are serialized as JSON.
- Cache keys are automatically namespaced.
- TTL must be a positive safe integer.
- Invalid TTL values throw a RangeError.
- Cache misses return null.
- Unavailable Redis operations return safe fallback values.
- Deleting an absent key is treated as successful.
- Cache commands have a bounded caller waiting time.

### TTL Return Values

| Value | Meaning |
| --- | --- |
| Positive integer | Remaining lifetime in seconds |
| 0 | Less than one second remaining |
| -1 | Key exists without expiration |
| -2 | Key does not exist |
| null | Redis unavailable or command failed |

## Health Endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/v1/health` | API health |
| GET | `/api/v1/health/ready` | Dependency readiness |
| GET | `/api/v1/health/ai` | AI service health |

### Readiness States

| Status | HTTP Code | MongoDB | Redis |
| --- | --- | --- | --- |
| ready | 200 | Connected | Connected |
| degraded | 200 | Connected | Unavailable |
| unavailable | 503 | Unavailable | Either |

### Healthy Readiness Response

```json
{
  "success": true,
  "status": "ready",
  "dependencies": {
    "mongodb": "connected",
    "redis": "connected"
  }
}
```

### Degraded Readiness Response

```json
{
  "success": true,
  "status": "degraded",
  "dependencies": {
    "mongodb": "connected",
    "redis": "unavailable"
  }
}
```

Actual responses also include a timestamp.

## Running the API

Run all commands from the monorepo root.

### Install Dependencies

```bash
pnpm install --frozen-lockfile
```

### Start Infrastructure

```bash
docker compose up -d
docker compose ps -a
```

Wait for infrastructure readiness before starting the API.

### Development Mode

```bash
pnpm --filter api dev
```

### Build the API

```bash
pnpm --filter api build
```

### Run the Compiled API

```bash
pnpm --filter api start
```

Default local address:

```text
http://127.0.0.1:4000
```

## Testing

Run all commands from the monorepo root.

### Test Database Isolation

Development and test environments use separate logical
databases.

| Service | Development | Testing |
| --- | --- | --- |
| MongoDB | shopmind_ai | shopmind_ai_test |
| Redis | Database 0 | Database 15 |

Default test connections:

```env
TEST_MONGODB_URI=mongodb://127.0.0.1:27017/shopmind_ai_test?replicaSet=rs0&directConnection=true
TEST_REDIS_URL=redis://127.0.0.1:6379/15
```

The test configuration is maintained in:

`tests/setup.ts`

Both test connection URLs can be overridden using
environment variables.

Use dedicated test database instances where possible.

Logical databases are not security boundaries.

Never configure automated tests to use production databases.

### TypeScript Validation

```bash
pnpm --filter api typecheck
pnpm --filter api typecheck:test
```

### Unit Tests

```bash
pnpm --filter api test:unit
```

Unit tests use mocked Redis commands and do not require
a running Redis instance.

### Integration Tests

```bash
pnpm --filter api test:integration
```

Current integration tests require a running Redis instance.

MongoDB infrastructure is available for future
authentication integration tests.

### All Automated Tests

```bash
pnpm --filter api test:all
```

### Smoke Tests

```bash
pnpm --filter api test:smoke
```

### Current Test Coverage

| Test Category | Count |
| --- | --- |
| Unit tests | 17 |
| Redis integration tests | 11 |
| Cache smoke checks | 8 |
| Total tests and smoke checks | 36 |

Coverage includes:

- Cache reads and writes.
- Cache misses.
- Key deletion.
- TTL validation.
- Automatic expiration.
- JSON serialization failures.
- Malformed cached data.
- Redis unavailability.
- Redis command failures.
- Cache command timeouts.
- Cache key namespacing.

MongoDB transaction behavior has been verified separately
through manual testing.

## Failure and Recovery Testing

Start the API and verify the readiness endpoint.

### Stop Redis

```bash
docker compose stop redis
```

The API should remain available with degraded readiness.

### Restore Redis

```bash
docker compose start redis
```

The API should automatically reconnect and return to
ready status without requiring a manual restart.

Recovery duration depends on connection attempts and
background recovery scheduling.

### Verify Infrastructure

```bash
docker compose ps -a
docker compose logs redis
docker compose logs mongodb
```

## CI/CD Integration

GitHub Actions is configured to provision MongoDB and Redis
using the repository Docker Compose configuration.

The CI pipeline validates:

1. Frozen dependency installation.
2. Docker Compose configuration.
3. MongoDB replica set initialization.
4. MongoDB and Redis readiness.
5. Linting.
6. TypeScript compilation.
7. Test TypeScript compilation.
8. Unit tests.
9. Redis integration tests.
10. Application builds.

Infrastructure logs are collected when validation fails.

CI containers and volumes are removed after execution.

The CI infrastructure is disposable and isolated from
local development databases.

Deployment workflows currently use mock deployment steps.

## Security Guidelines

- Bind local database ports to localhost.
- Do not expose MongoDB or Redis directly to the public internet.
- Never commit database credentials or internal API keys.
- Use private networking in production.
- Configure database authentication and authorization.
- Configure Redis authentication and appropriate ACLs.
- Use TLS for production connections.
- Avoid logging credentials or sensitive cached values.
- Do not cache passwords or raw authentication tokens.
- Do not use the cache as the authoritative store for
  payments, inventory, or authorization decisions.
- Use separate security services for authentication
  rate limiting and other security-critical operations.

## Known Limitations

- Cache command deadlines limit caller waiting time but
  do not cancel commands already submitted to Redis.
- Timed-out writes or deletions may still execute later.
- Generic cache types do not provide runtime schema validation.
- Cache misses and read failures both return null.
- Application-specific cache invalidation is not yet implemented.
- Production Redis authentication, TLS, memory limits,
  eviction policies, and monitoring require deployment configuration.
- The cache is not intended for security-critical operations.
- The MongoDB replica set has only one member.
- Database high availability and failover are not implemented.
- Permanent automated MongoDB transaction tests are pending.
- Full backup restoration testing is pending.
- Production deployment automation is not yet implemented.

## Troubleshooting

### MongoDB Connection Refused

Verify the MongoDB container:

```bash
docker compose ps -a
docker compose logs mongodb
```

Verify replica set initialization:

```bash
docker compose logs mongodb-init
```

Verify the writable primary:

```bash
docker compose exec mongodb mongosh --quiet --eval 'db.hello()'
```

Ensure that the MongoDB URI includes:

```text
replicaSet=rs0&directConnection=true
```

### Redis Connection Refused

Verify the Redis container:

```bash
docker compose ps -a
docker compose exec redis redis-cli ping
```

### API Reports Degraded Status

Check Redis availability and API recovery logs.

### Redis Integration Tests Fail

Verify the Redis container and test connection URL.

Ensure the test environment uses the intended Redis
database rather than development or production data.

### API Port Already in Use

Stop the existing API process before starting another
instance.

### Infrastructure Data Protection

Use the following command to stop infrastructure:

```bash
docker compose stop
```

To remove containers while preserving named volumes:

```bash
docker compose down
```

Do not use `docker compose down --volumes` unless
permanent deletion of database data is intended.

## Related Documentation

- [Project README](../../README.md)
- [Infrastructure Guide](../../docs/infrastructure.md)
- [Python AI Service Documentation](../ai-service/README.md)

## Version

0.0.1