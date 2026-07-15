# Architecture

Controllers validate and authorize HTTP requests. Application services orchestrate work. Pure calculation, tax, currency, comparison, summary, and break-even services contain no HTTP logic. Prisma repositories isolate persistence; provider interfaces isolate email, rates, and object storage. PostgreSQL is authoritative, Redis/BullMQ runs retryable jobs, and API/worker processes share the same compiled artifact.

The dependency direction is HTTP → application → domain → provider interface. Prisma and external adapters implement those interfaces. Financial services accept and return decimal-safe values and are unit-testable without infrastructure.

Pino request-completion events and BullMQ lifecycle events are the stable metrics integration points. Production deployments should connect them to OpenTelemetry/Prometheus counters for request latency/status, calculation failures, queue depth, retry count, failed jobs, provider latency, and stale exchange-rate use.
