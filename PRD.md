# Product Requirements Document

## Product

Multi-company ERP for trading, distribution, services, and manufacturing businesses.

## Status

Version: 0.1

Current scope excludes HR and payroll. They may be added in a later release.

## Problem

Companies need one system to manage sales, purchasing, inventory, accounting, and production without mixing data between legal entities. Manual spreadsheets create duplicate records, inaccurate stock, delayed reporting, and weak auditability.

## Goals

- Support multiple independent companies in one application.
- Separate operational and financial data by company.
- Track stock at warehouse, location, variant, batch, and serial level.
- Connect sales, purchasing, inventory, and accounting workflows.
- Support manufacturing through BOM and production orders.
- Provide role-based access and audit history.
- Keep transactions traceable from source document to journal and stock movement.

## Non-Goals

- HR, attendance, leave, and payroll in version 0.1.
- Full tax filing and government submission integrations.
- Point-of-sale hardware integrations.
- Advanced demand forecasting.
- Native mobile application.
- Automatic accounting configuration without company review.

## Users and Roles

### System Administrator

- Manage users, roles, permissions, and company access.
- Configure company settings and reference data.

### Company Administrator

- Manage company master data, branches, warehouses, products, customers, and suppliers.
- Configure taxes, price lists, and approval rules.

### Sales User

- Create quotations and sales orders.
- View permitted customers and product prices.
- Track delivery and invoice status.

### Purchasing User

- Create purchase requests and purchase orders.
- Manage supplier documents and goods receipts.

### Warehouse User

- Receive, pick, transfer, adjust, and count stock.
- Manage batches and serial numbers where required.

### Accountant

- Configure chart of accounts and fiscal periods.
- Post journals, payments, expenses, and accounting corrections.
- View financial reports.

### Production User

- Configure BOMs and work centers.
- Create and complete production orders.
- Track material usage and finished goods.

### Manager

- Approve configured documents.
- View dashboards and company reports.

## Multi-Company Model

```text
User
  -> User Companies
      -> Company
          -> Branch
              -> Warehouse
```

- Company represents a legal entity.
- Branch represents an operating location within a company.
- Warehouse represents a stock location within a company.
- Users may have access to one or more companies.
- Products are company-scoped in initial schema.
- Customers, suppliers, taxes, accounts, prices, stock, documents, and reports are company-scoped.
- The same document number may exist in different companies but not twice in one company.

## Functional Requirements

### Foundation and Access

- Create and deactivate companies.
- Create branches and warehouses.
- Assign users to companies.
- Assign roles and permissions.
- Select active company for each session.
- Reject requests for companies outside user access.
- Record audit events for sensitive changes.

### Product Catalog

- Create categories, brands, units, products, attributes, and variants.
- Support simple, variable, service, raw material, and finished good products.
- Assign SKU and optional barcode to every variant.
- Assign cost and selling price to variants.
- Support company-specific price lists.
- Support batch and serial tracking flags.
- Prevent duplicate SKU, barcode, and variant combinations.

### Customers and Suppliers

- Create and update company-scoped customer records.
- Create and update company-scoped supplier records.
- Store tax number, contact, address, and credit limit.
- Deactivate records without removing transaction history.

### Sales

- Create quotations with item, quantity, price, discount, and tax.
- Convert accepted quotation to sales order.
- Confirm sales orders and reserve stock when policy requires.
- Create delivery from sales order.
- Create sales invoice and record customer payment.
- Track draft, confirmed, processing, completed, cancelled, and payment states.
- Produce customer receivable balance.

### Purchasing

- Create purchase requests.
- Convert approved request to purchase order.
- Record supplier, item, quantity, price, discount, and tax.
- Receive goods into warehouse.
- Create purchase invoice and supplier payment.
- Track outstanding payable balance.

### Inventory

- Show available, reserved, and total stock.
- Track stock by company, warehouse, location, variant, batch, and serial.
- Record receipts, sales, transfers, adjustments, returns, and production movements.
- Transfer stock between warehouses.
- Perform stock opname and record differences.
- Prevent invalid negative stock.
- Preserve immutable stock transaction history.

### Accounting

- Configure company chart of accounts.
- Open and close fiscal periods.
- Create balanced journal entries.
- Link journals to source documents.
- Record cash, bank, customer, supplier, and expense transactions.
- Support accounts receivable and accounts payable.
- Provide general ledger, trial balance, profit and loss, balance sheet, and cash movement reports.
- Prevent posting into closed periods.

### Production

- Configure work centers and hourly cost.
- Create BOM versions for finished variants.
- Define material quantity and scrap percentage.
- Create production orders.
- Consume raw materials.
- Receive finished goods.
- Calculate production cost from material and work-center usage.

### Approval Workflow

- Configure workflow per company and document type.
- Define ordered approval steps and required role.
- Submit eligible documents for approval.
- Approve, reject, or cancel with actor and timestamp.
- Prevent posting before required approval completes.

## Core Workflows

### Order to Cash

```text
Quotation -> Sales Order -> Delivery -> Sales Invoice -> Customer Payment
```

Expected result: stock decreases on approved delivery policy, receivable is created on posted invoice, payment reduces receivable, and accounting journals are traceable.

### Procure to Pay

```text
Purchase Request -> Purchase Order -> Goods Receipt -> Purchase Invoice -> Supplier Payment
```

Expected result: stock increases on posted receipt, payable is created on posted invoice, payment reduces payable, and journals are traceable.

### Manufacture to Stock

```text
BOM -> Production Order -> Material Consumption -> Finished Goods Receipt
```

Expected result: raw material stock decreases, finished goods stock increases, and production cost is recorded.

### Stock Transfer

```text
Draft -> Approved -> In Transit -> Completed
```

Expected result: source warehouse decreases and destination warehouse increases exactly once.

## Business Rules

- All transactional data belongs to one company.
- Cross-company references are invalid.
- Posted accounting and stock records are immutable.
- Journal total debit must equal total credit.
- Invoice total is calculated by server.
- Stock balance changes and stock history insert must be atomic.
- Company, branch, warehouse, product variant, customer, supplier, and account must be active for new documents.
- A closed fiscal period cannot receive new posted journals.
- A cancelled document cannot be completed.
- Duplicate idempotency keys must not create duplicate payments or postings.

## Initial Database Entities

- Foundation: companies, branches, users, roles, permissions, user_companies.
- Master: customers, suppliers, products, variants, attributes, units, taxes, currencies, warehouses.
- Sales: quotations, sales_orders, deliveries, sales_invoices, customer_payments.
- Purchasing: purchase_requests, purchase_orders, goods_receipts, purchase_invoices, supplier_payments.
- Inventory: stock_balances, stock_transactions, transfers, stock_opnames, batches, serials.
- Accounting: fiscal_periods, chart_of_accounts, journal_entries, cash_accounts, expenses.
- Production: work_centers, bill_of_materials, production_orders, materials, outputs.
- Governance: approval_workflows, approval_requests, audit_logs, attachments.

## Reporting Requirements

### Operational

- Sales by period, company, branch, customer, and product.
- Purchase by period, supplier, and product.
- Stock card and stock valuation.
- Current stock by warehouse and variant.
- Low-stock report.
- Open sales orders and purchase orders.
- Delivery and receipt status.

### Financial

- Accounts receivable aging.
- Accounts payable aging.
- General ledger.
- Trial balance.
- Profit and loss.
- Balance sheet.
- Cash and bank movement.

### Management

- Revenue, purchase, gross margin, and stock value by company.
- Production output and material variance.
- Approval queue and overdue documents.

## Non-Functional Requirements

- PostgreSQL is system of record.
- API uses NestJS and versioned REST endpoints.
- All API endpoints enforce authentication and company authorization.
- Use database transactions for financial and stock operations.
- Support pagination, filtering, sorting, and export-safe queries.
- Use indexes for company, date, status, document number, and foreign-key lookups.
- Do not log passwords, tokens, payment secrets, or sensitive personal data.
- Audit important create, update, post, void, approve, reject, and login events.
- Backups and restore procedures must be defined before production launch.

## MVP Acceptance Criteria

- Two companies can exist in one database.
- User assigned to Company A cannot read or modify Company B data.
- Same SKU and document number can be used in different companies but not duplicated within one company.
- Product variants have independent price and stock.
- Sales delivery updates stock atomically.
- Goods receipt updates stock atomically.
- Posted invoice creates balanced accounting journal.
- Payment updates receivable or payable exactly once.
- Warehouse transfer moves stock exactly once.
- Stock opname records system quantity, counted quantity, and difference.
- Production order consumes materials and receives finished goods.
- Approval blocks configured documents until required approval is complete.
- Audit log identifies company, user, action, table, record, and timestamp.
- `erp_schema.sql` applies successfully to an empty PostgreSQL database.

## Future Scope

- HR, employee, attendance, leave, and payroll.
- E-commerce and marketplace integrations.
- Banking and payment gateway integrations.
- Tax reporting integration.
- Budgeting and forecasting.
- Asset management.
- Maintenance management.
- Multi-currency revaluation.
- Global product catalog shared across companies.
