# ERP Multi-Company Agent Guide

## Project Context

Project is multi-company ERP built around:

- Backend: NestJS and TypeScript
- Database: PostgreSQL
- ORM: Prisma
- Cache and distributed locks: Redis
- Background jobs: BullMQ
- Database schema reference: `erp_schema.sql`
- HR and payroll: out of current scope

## Core Rules

- Preserve company data isolation in every business query.
- Every company-owned transaction must carry `company_id`.
- Validate that referenced branch, warehouse, customer, supplier, product, and account belong to active company.
- Never trust `company_id` from request body. Resolve active company from authenticated user context.
- Use UUID primary keys and UTC timestamps.
- Use database transactions for stock, invoice, payment, and journal changes.
- Do not delete posted financial, inventory, or audit records. Void or reverse them.
- Store money as `NUMERIC`, never floating point.
- Store quantities as `NUMERIC`; respect unit decimal precision.
- Use integer minor units only when an external integration requires it.
- Keep document numbers unique per company and document type.
- Validate state transitions in the service layer.
- Keep controllers thin. Put business rules in application services.
- Use DTO validation with `class-validator`.
- Do not expose Prisma models directly from API responses.
- Hash passwords with Argon2 or bcrypt. Never log credentials or secrets.
- Record actor and timestamps for mutations.

## Domain Rules

### Company

- Company is legal entity and top-level tenant.
- Branch belongs to exactly one company.
- Warehouse belongs to one company and may belong to one branch.
- User may access one or more companies.
- Company-scoped uniqueness must use composite keys such as `(company_id, code)`.

### Product and Variant

- `products` is the parent catalog record.
- `product_variants` is the sellable and stockable SKU.
- Stock, barcode, price, batch, and serial tracking belong to variant level.
- A variant combination must not be duplicated for one product.
- Product and variant must be active before use in new transactions.

### Inventory

- `stock_transactions` is immutable history.
- `stock_balances` is the current projection.
- Update balance and insert transaction in one database transaction.
- Prevent negative available stock unless explicitly enabled by company policy.
- Respect batch and serial requirements configured on product.
- Use row locking when changing balances concurrently.

### Sales and Purchasing

- Draft documents may be edited.
- Posted or completed documents are immutable.
- Cancellation must create a reversal where stock or accounting was affected.
- Invoice totals must be calculated server-side.
- Never accept final totals from clients as authoritative.

### Accounting

- Every posted journal must balance: total debit equals total credit.
- Posted journals cannot be edited or deleted.
- Closed fiscal periods reject new postings.
- Account, tax, customer, supplier, and company references must be validated together.

## State Transitions

Use explicit transition maps. Do not update status directly from arbitrary controllers.

```text
draft -> submitted -> approved -> completed
draft -> cancelled
submitted -> rejected
approved -> cancelled
```

Allowed states differ by document type and must be covered by tests.

## API Conventions

- Prefix routes with `/api/v1`.
- Use plural resource names: `/sales-orders`, `/purchase-orders`.
- Use pagination for collection endpoints.
- Return consistent errors with code, message, and field details.
- Require idempotency keys for payment and posting endpoints where retries are possible.
- Use authorization guards for role and company access.
- Apply rate limiting to authentication endpoints.

## Module Structure

Preferred NestJS structure:

```text
src/
  common/
  auth/
  companies/
  catalog/
  customers/
  suppliers/
  inventory/
  sales/
  purchasing/
  accounting/
  production/
  approvals/
  audit/
  prisma/
  jobs/
```

Each module should separate controller, application service, DTO, repository/query code, and tests when complexity justifies it.

## State Management

- PostgreSQL is source of truth.
- Redis is for cache, session, rate limiting, and short-lived locks only.
- BullMQ is for email, reports, imports, exports, and integrations.
- Do not use Redis as primary ERP storage.
- Invalidate company-scoped cache after mutations.
- Use CQRS only for domains that need separate read models or complex workflows.

## Testing Requirements

- Unit-test calculations, authorization, status transitions, and domain rules.
- Integration-test Prisma transactions and company isolation.
- Test duplicate document numbers across companies.
- Test cross-company reference rejection.
- Test concurrent stock updates.
- Test balanced and unbalanced journals.
- Add regression test for every production bug.

## Database Changes

- Treat `erp_schema.sql` as initial reference schema.
- Future changes must use versioned migrations.
- Never edit production schema manually without a migration.
- Add indexes based on query patterns and company scope.
- Review foreign-key delete behavior before changing it.
- Seed only safe reference data; never seed real credentials.

## Documentation & Postman Sync Rule (MANDATORY)

- **Always auto-update `API_DOCS.md`**: Whenever any API route, controller, endpoint, query parameter, DTO, or payload is created, modified, or removed, update `API_DOCS.md` in the same response without needing explicit user prompt.
- **Always auto-sync `postman_collection.json`**: Update the Postman collection file whenever endpoints or parameters change.

## Definition of Done

- Feature has DTO validation and authorization.
- Company isolation is tested.
- Business operation uses transaction where required.
- Audit behavior is defined.
- `API_DOCS.md` and `postman_collection.json` are automatically updated and kept in sync.
- Tests pass and migration applies to an empty PostgreSQL database.
- No secrets, tokens, or personal production data are committed.
