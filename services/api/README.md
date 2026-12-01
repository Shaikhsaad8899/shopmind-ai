# ShopMind AI - Express API

The business backend for ShopMind AI, responsible for
application APIs, database access, caching and communication
with the Python AI microservice.

## Technology Stack

- Node.js
- Express.js
- TypeScript
- MongoDB
- Mongoose
- Redis
- Zod
- Pino
- Node.js Test Runner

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
│   ├── routes/
│   ├── services/
│   │   └── cache.service.ts
│   ├── app.ts
│   └── server.ts
├── tests/
│   ├── integration/
│   ├── unit/
│   └── setup.ts
├── .env.example
├── package.json
├── tsconfig.json
└── tsconfig.test.json
```

## Environment Configuration

Create a local `.env` file using `.env.example`.

| Variable | Description |
|---|---|
| NODE_ENV | Application environment |
| PORT | API port, defaults to 4000 |
| STOREFRONT_URL | Storefront origin |
| ADMIN_URL | Admin application origin |
| MONGODB_URI | MongoDB connection URI |
| REDIS_URL | Redis connection URI |
| AI_SERVICE_URL | Optional Python AI service origin |
| INTERNAL_API_KEY | Internal service authentication key |
| AI_SERVICE_TIMEOUT_MS | AI service request timeout |

Never commit environment files containing credentials.

## Local Redis Setup

Create the Redis container if it does not already exist:

```bash
docker run -d --name shopmind-redis -p 127.0.0.1:6379:6379 redis:7-alpine
```

Start an existing container:

```bash
docker start shopmind-redis
```

Verify connectivity:

```bash
docker exec shopmind-redis redis-cli ping
```

Expected response:

```text
PONG
```

Configure the local environment:

```env
REDIS_URL=redis://127.0.0.1:6379
```

## Redis Responsibilities

Redis currently provides an optional, reusable caching layer.

Future use cases may include:

- Product catalog caching
- Category caching
- Search result caching
- AI response caching where appropriate
- Temporary application data

Security-sensitive features require separate reliability
and failure-handling policies.

MongoDB remains the primary source of truth.

## Redis Configuration

| Setting | Value |
|---|---|
| Default cache TTL | 300 seconds |
| Cache key prefix | shopmind:cache: |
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

| Function | Purpose | Failure fallback |
|---|---|---|
| getCache | Retrieve cached JSON data | null |
| setCache | Store JSON data with TTL | false |
| deleteCache | Delete a cached key | false |
| getCacheTTL | Retrieve remaining TTL | null |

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
|---|---|
| Positive integer | Remaining lifetime in seconds |
| 0 | Less than one second remaining |
| -1 | Key exists without expiration |
| -2 | Key does not exist |
| null | Redis unavailable or command failed |

## Health Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /api/v1/health | API health |
| GET | /api/v1/health/ready | Dependency readiness |
| GET | /api/v1/health/ai | AI service health |

### Readiness States

| Status | HTTP Code | MongoDB | Redis |
|---|---:|---|---|
| ready | 200 | Connected | Connected |
| degraded | 200 | Connected | Unavailable |
| unavailable | 503 | Unavailable | Either |

Example healthy readiness response:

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

Example degraded readiness response:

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

Run from the monorepo root:

```bash
pnpm --filter api dev
```

Build the API:

```bash
pnpm --filter api build
```

Run the compiled API:

```bash
pnpm --filter api start
```

Default local address:

```text
http://127.0.0.1:4000
```

## Testing

Run all commands from the monorepo root.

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

Integration tests require Redis.

The default test Redis URL is:

```text
redis://127.0.0.1:6379/15
```

Use TEST_REDIS_URL to override the test connection.

Use a dedicated test Redis instance where possible.
Redis logical databases are not security boundaries.

### All Automated Tests

```bash
pnpm --filter api test:all
```

### Smoke Tests

```bash
pnpm --filter api test:smoke
```

### Current Test Coverage

- 17 unit tests
- 11 integration tests
- 8 cache smoke checks

Coverage includes:

- Cache reads and writes
- Cache misses
- Key deletion
- TTL validation
- Automatic expiration
- JSON serialization failures
- Malformed cached data
- Redis unavailability
- Redis command failures
- Cache command timeouts
- Cache key namespacing

## Failure and Recovery Testing

Start the API and verify the readiness endpoint.

Stop Redis:

```bash
docker stop shopmind-redis
```

The API should remain available with degraded readiness.

Restore Redis:

```bash
docker start shopmind-redis
```

The API should automatically reconnect and return to
ready status without requiring a manual restart.

Recovery duration depends on connection attempts and
background recovery scheduling.

## CI/CD Integration

GitHub Actions provisions a Redis service container
for integration testing.

The CI pipeline validates:

- Dependency installation
- Linting
- TypeScript compilation
- Test TypeScript compilation
- Unit tests
- Redis integration tests
- Application builds

Deployment workflows currently use mock deployment steps.

## Security Guidelines

- Bind local Redis ports to localhost.
- Do not expose Redis directly to the public internet.
- Never commit Redis credentials.
- Use private networking in production.
- Configure Redis authentication and appropriate ACLs.
- Use TLS for production connections where required.
- Avoid logging credentials or sensitive cached values.
- Do not cache passwords or raw authentication tokens.
- Do not use this cache as the authoritative store for
  payments, inventory or authorization decisions.

## Known Limitations

- Cache command deadlines limit caller waiting time but
  do not cancel commands already submitted to Redis.
- Timed-out writes or deletions may still execute later.
- Generic cache types do not provide runtime schema validation.
- Cache misses and read failures both return null.
- Application-specific cache invalidation is not yet implemented.
- Production Redis authentication, TLS, memory limits,
  eviction policies and monitoring require deployment configuration.
- The cache is not intended for security-critical operations.

## Troubleshooting

### Redis connection refused

Verify the Redis container:

```bash
docker ps
docker exec shopmind-redis redis-cli ping
```

### API reports degraded status

Check Redis availability and API recovery logs.

### Redis integration tests fail

Verify the Redis container and test connection URL.

### API port already in use

Stop the existing API process before starting another instance.

## Version

0.0.1