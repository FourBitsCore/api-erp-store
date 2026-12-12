# ERP Multi-Company API Documentation

Base URL: `http://localhost:3000/api/v1`

## Default Credentials

| Field | Value |
|-------|-------|
| Username | `admin` |
| Password | `ChangeMe123!` |
| Email | `admin@example.com` |

> **Penting:** Ganti password admin setelah login pertama kali.

## Quick Start

```bash
# 1. Jalankan server
npm run dev

# 2. Login
TOKEN=$(curl -s -X POST http://localhost:3000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"ChangeMe123!"}' \
  | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['accessToken'])")

# 3. Buat company (otomatis jadi ADMIN)
CID=$(curl -s -X POST http://localhost:3000/api/v1/companies \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"code":"MYCO","name":"PT My Company","currencyCode":"IDR"}' \
  | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['id'])")

# 4. Gunakan token + company ID untuk semua request
curl -H "Authorization: Bearer $TOKEN" \
     -H "X-Company-Id: $CID" \
     http://localhost:3000/api/v1/branches
```

---

## Authentication

Semua endpoint memerlukan JWT token di header `Authorization: Bearer <token>`, kecuali endpoint bertanda `@Public()`.

Setiap request ke endpoint yang membutuhkan company scope harus menyertakan header:

```
X-Company-Id: <uuid>
```

Header ini digunakan untuk menentukan company aktif saat ini. User harus terdaftar di company tersebut.

> **Catatan:** Endpoint `POST /companies`, `GET /companies`, dan `GET /auth/me` **tidak memerlukan** header `X-Company-Id` karena menggunakan decorator `@SkipCompany()`. Ini memungkinkan user membuat company baru sebelum memiliki company.

### Setup Awal (First-Time Setup)

Untuk penggunaan pertama kali, ikuti langkah berikut:

```bash
# 1. Login
curl -X POST http://localhost:3000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"ChangeMe123!"}'

# 2. Buat company baru (otomatis assign user sebagai ADMIN)
curl -X POST http://localhost:3000/api/v1/companies \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"code":"MYCO","name":"PT My Company","currencyCode":"IDR"}'

# 3. Copy company ID dari response, lalu gunakan untuk semua request lain
curl -H "Authorization: Bearer <token>" \
     -H "X-Company-Id: <company-uuid>" \
     http://localhost:3000/api/v1/branches
```

## Response Format

Semua response dibungkus dalam format:

```json
{
  "success": true,
  "data": { ... },
  "message": "ok"
}
```

Error response:

```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human readable message",
    "details": { ... }
  }
}
```

## Pagination

Semua list endpoint mendukung query params:

| Param | Type | Default | Description |
|-------|------|---------|-------------|
| `page` | number | 1 | Halaman (min 1) |
| `limit` | number | 20 | Jumlah data per halaman (1-100) |
| `sort` | string | — | Format: `fieldName:asc` atau `fieldName:desc` |

Response paginated:

```json
{
  "data": [ ... ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 150,
    "totalPages": 8
  }
}
```

## Idempotency

Beberapa endpoint pembayaran dan posting mendukung header `Idempotency-Key` untuk mencegah duplikasi. Kirim string unik sebagai key.

---

# Table of Contents

1. [Auth](#1-auth)
2. [Health](#2-health)
3. [Companies](#3-companies)
4. [Branches](#4-branches)
5. [Warehouses](#5-warehouses)
6. [Users](#6-users)
7. [Roles & Permissions](#7-roles--permissions)
8. [Customers](#8-customers)
9. [Suppliers](#9-suppliers)
10. [Product Categories](#10-product-categories)
11. [Brands](#11-brands)
12. [Taxes](#12-taxes)
13. [Products](#13-products)
14. [Product Variants](#14-product-variants)
15. [Price Lists](#15-price-lists)
16. [Stock Balances](#16-stock-balances)
17. [Stock Transactions](#17-stock-transactions)
18. [Stock Transfers](#18-stock-transfers)
19. [Stock Opnames](#19-stock-opnames)
20. [Quotations](#20-quotations)
21. [Sales Orders](#21-sales-orders)
22. [Deliveries](#22-deliveries)
23. [Sales Invoices](#23-sales-invoices)
24. [Customer Payments](#24-customer-payments)
25. [Sales Reports](#25-sales-reports)
26. [Purchase Requests](#26-purchase-requests)
27. [Purchase Orders](#27-purchase-orders)
28. [Goods Receipts](#28-goods-receipts)
29. [Purchase Invoices](#29-purchase-invoices)
30. [Supplier Payments](#30-supplier-payments)
31. [Purchase Reports](#31-purchase-reports)
32. [Chart of Accounts](#32-chart-of-accounts)
33. [Fiscal Periods](#33-fiscal-periods)
34. [Journal Entries](#34-journal-entries)
35. [Accounting Settings](#35-accounting-settings)
36. [Expenses](#36-expenses)
37. [Cash Accounts](#37-cash-accounts)
38. [Accounting Reports](#38-accounting-reports)
39. [Work Centers](#39-work-centers)
40. [Bill of Materials](#40-bill-of-materials)
41. [Production Orders](#41-production-orders)
42. [Approval Workflows](#42-approval-workflows)
43. [Approval Requests](#43-approval-requests)
44. [Audit Logs](#44-audit-logs)

---

## Common Types

### Money / Amount
String numerik, contoh: `"15000.00"`, `"0"`, `"99999999.99"`

### Quantity
String numerik desimal, contoh: `"10"`, `"1.5"`, `"0.001"`

### UUID
String format UUID v4: `"550e8400-e29b-41d4-a716-446655440000"`

### Date
ISO 8601 date string: `"2025-01-15"`

### DateTime
ISO 8601 datetime string: `"2025-01-15T10:30:00.000Z"`

---

## 1. Auth

### POST `/auth/login`

@Public() - Rate limit: 10 requests / 60 detik

**Body:**
```json
{
  "username": "admin",
  "password": "secret123"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "accessToken": "eyJ...",
    "refreshToken": "eyJ...",
    "user": {
      "id": "uuid",
      "username": "admin",
      "email": "admin@example.com",
      "fullName": "System Administrator"
    },
    "companies": []
  }
}
```

> **Catatan:** Field `companies` berisi daftar company yang dimiliki user. Kosong jika user belum memiliki company.

### POST `/auth/refresh`

@Public() - Rate limit: 20 requests / 60 detik

**Body:**
```json
{
  "refreshToken": "eyJ..."
}
```

**Response:**
```json
{
  "data": {
    "accessToken": "eyJ...",
    "refreshToken": "eyJ..."
  }
}
```

### GET `/auth/me`

@SkipCompany() — **Tidak memerlukan header `X-Company-Id`.**

Mengembalikan informasi user, daftar company, roles, dan permissions.

**Response:**
```json
{
  "success": true,
  "data": {
    "user": {
      "id": "uuid",
      "username": "admin",
      "email": "admin@example.com",
      "fullName": "System Administrator",
      "lastLoginAt": "2025-01-15T10:30:00.000Z"
    },
    "companies": [
      {
        "id": "uuid",
        "code": "DEMO",
        "name": "PT Demo Utama",
        "status": "active"
      }
    ],
    "activeCompany": null,
    "roles": ["ADMIN"],
    "permissions": ["*"]
  }
}
```

> **Catatan:** Field `roles` dan `permissions` kosong jika tidak ada `X-Company-Id` header. Kirim header untuk mendapatkan roles/permissions perusahaan.

---

## 2. Health

### GET `/health`

@Public()

**Response:**
```json
{
  "data": {
    "status": "ok",
    "timestamp": "2025-01-15T10:30:00.000Z"
  }
}
```

---

## 3. Companies

### POST `/companies`

@SkipCompany() — Permission: `companies:create` (dari global ADMIN role)

Membuat company baru. **Tidak memerlukan header `X-Company-Id`.**

Otomatis melakukan:
1. Membuat company baru
2. Assign pembuat sebagai anggota company (`UserCompany`) dengan `isDefault: true`
3. Assign role `ADMIN` ke pembuat untuk company baru

**Body:**
```json
{
  "code": "DEMO",
  "name": "PT Demo Utama",
  "legalName": "PT Demo Utama Indonesia",
  "taxNumber": "1234567890",
  "email": "info@demo.com",
  "phone": "021-123456",
  "address": "Jl. Sudirman No. 1",
  "currencyCode": "IDR"
}
```

**Required:** `code`, `name`

**Response:**
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "code": "DEMO",
    "name": "PT Demo Utama",
    "currencyCode": "IDR",
    "timezone": "Asia/Jakarta",
    "status": "active",
    "createdAt": "2025-01-15T10:30:00.000Z",
    "updatedAt": "2025-01-15T10:30:00.000Z"
  }
}
```

> **Tips:** Setelah membuat company, copy `id` dari response dan gunakan sebagai nilai header `X-Company-Id` untuk semua request selanjutnya.

### GET `/companies`

@SkipCompany() — **Tidak memerlukan header `X-Company-Id`.**

Mengembalikan daftar company yang dimiliki oleh user yang sedang login.

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "code": "DEMO",
      "name": "PT Demo Utama",
      "legalName": "PT Demo Utama Indonesia",
      "taxNumber": "1234567890",
      "email": "info@demo.com",
      "phone": "021-123456",
      "address": "Jl. Sudirman No. 1",
      "currencyCode": "IDR",
      "timezone": "Asia/Jakarta",
      "status": "active",
      "createdAt": "2025-01-15T10:30:00.000Z",
      "updatedAt": "2025-01-15T10:30:00.000Z"
    }
  ]
}
```

### GET `/companies/:id`

**Response:** Object company tunggal.

### PATCH `/companies/:id`

Permission: `companies:update`

**Body:** Field mana saja yang ingin diupdate (partial).

### POST `/companies/:id/deactivate`

Permission: `companies:update`

Set status company menjadi `inactive`.

---

## 4. Branches

### POST `/branches`

Permission: `branches:create`

**Body:**
```json
{
  "code": "HQ",
  "name": "Head Office",
  "email": "hq@demo.com",
  "phone": "021-111111",
  "address": "Jl. Gatot Subroto No. 10"
}
```

**Required:** `code`, `name`

### GET `/branches`

**Response:** Array of branches.

### PATCH `/branches/:id`

Permission: `branches:update`

### POST `/branches/:id/deactivate`

Permission: `branches:update`

---

## 5. Warehouses

### POST `/warehouses`

Permission: `warehouses:create`

**Body:**
```json
{
  "code": "WH-MAIN",
  "name": "Main Warehouse",
  "branchId": "uuid",
  "address": "Jl. Industri No. 5"
}
```

**Required:** `code`, `name`

### GET `/warehouses`

**Response:** Array of warehouses.

### GET `/warehouses/:id`

### PATCH `/warehouses/:id`

Permission: `warehouses:update`

### POST `/warehouses/:id/deactivate`

---

## 6. Users

### POST `/users`

Permission: `users:create`

**Body:**
```json
{
  "username": "john",
  "email": "john@demo.com",
  "password": "secret123",
  "fullName": "John Doe",
  "companyIds": ["uuid1", "uuid2"],
  "roles": [
    { "roleCode": "SALES", "companyId": "uuid1" },
    { "roleCode": "MANAGER", "companyId": null }
  ]
}
```

**Required:** `username`, `email`, `password` (min 8), `fullName`

### GET `/users`

Permission: `users:read`

**Response:** Array of users (tanpa password hash).

### POST `/users/:id/companies`

Permission: `users:update`

**Body:**
```json
{
  "companyIds": ["uuid1", "uuid2"]
}
```

### POST `/users/:id/roles`

Permission: `users:update`

**Body:**
```json
{
  "roleCode": "SALES",
  "companyId": "uuid"
}
```

---

## 7. Roles & Permissions

Roles tersedia: `ADMIN`, `MANAGER`, `SALES`, `PURCHASING`, `WAREHOUSE`, `ACCOUNTING`, `PRODUCTION`

### Permission Groups

| Group | Permissions |
|-------|------------|
| Companies | `companies:create`, `companies:update` |
| Branches | `branches:create`, `branches:update` |
| Warehouses | `warehouses:create`, `warehouses:update` |
| Users | `users:create`, `users:read`, `users:update` |
| Products | `products:create`, `products:read`, `products:update` |
| Product Variants | `product_variants:create`, `product_variants:read`, `product_variants:update` |
| Taxes | `taxes:create`, `taxes:update` |
| Price Lists | `price_lists:create`, `price_lists:update` |
| Customers | `customers:create`, `customers:read`, `customers:update` |
| Suppliers | `suppliers:create`, `suppliers:read`, `suppliers:update` |
| Stock | `stock:read`, `stock_adjustments:create` |
| Stock Transfers | `stock_transfers:create`, `stock_transfers:approve` |
| Stock Opnames | `stock_opnames:create`, `stock_opnames:approve` |
| Quotations | `quotations:create`, `quotations:read`, `quotations:update` |
| Sales Orders | `sales_orders:create`, `sales_orders:read`, `sales_orders:update`, `sales_orders:approve` |
| Deliveries | `deliveries:create`, `deliveries:read`, `deliveries:ship` |
| Sales Invoices | `sales_invoices:create`, `sales_invoices:read`, `sales_invoices:post`, `sales_invoices:void` |
| Customer Payments | `customer_payments:create`, `customer_payments:read`, `customer_payments:void` |
| Purchase Requests | `purchase_requests:create`, `purchase_requests:read`, `purchase_requests:approve` |
| Purchase Orders | `purchase_orders:create`, `purchase_orders:read`, `purchase_orders:update`, `purchase_orders:approve` |
| Goods Receipts | `goods_receipts:create`, `goods_receipts:read`, `goods_receipts:post`, `goods_receipts:void` |
| Purchase Invoices | `purchase_invoices:create`, `purchase_invoices:read`, `purchase_invoices:post`, `purchase_invoices:void` |
| Supplier Payments | `supplier_payments:create`, `supplier_payments:read`, `supplier_payments:void` |
| Accounts | `accounts:create`, `accounts:read`, `accounts:update` |
| Fiscal Periods | `fiscal_periods:create`, `fiscal_periods:update` |
| Journal Entries | `journal_entries:create`, `journal_entries:read`, `journal_entries:post`, `journal_entries:void` |
| Accounting Settings | `accounting_settings:read`, `accounting_settings:update` |
| Reports | `reports:read` |
| Audit Logs | `audit_logs:read` |
| Work Centers | `work_centers:create`, `work_centers:read`, `work_centers:update` |
| Bill of Materials | `bill_of_materials:create`, `bill_of_materials:read`, `bill_of_materials:update` |
| Production Orders | `production_orders:create`, `production_orders:read`, `production_orders:update` |
| Expenses | `expenses:create`, `expenses:read`, `expenses:post`, `expenses:void` |
| Cash Accounts | `cash_accounts:create`, `cash_accounts:read` |
| Approval Workflows | `approval_workflows:create`, `approval_workflows:read`, `approval_workflows:update` |
| Approval Requests | `approval_requests:create`, `approval_requests:read`, `approval_requests:approve` |

### Role → Permission Mapping

| Role | Permissions |
|------|------------|
| **ADMIN** | `*` (semua) |
| **MANAGER** | `reports:read`, `users:read`, `*_approve` untuk sales orders, purchase requests, purchase orders, stock transfers, stock opnames, `approval_workflows:*`, `approval_requests:*` |
| **SALES** | `quotations:*`, `sales_orders: CRUD`, `deliveries:create/read/ship`, `sales_invoices:*`, `customer_payments:create/read`, `customers:*`, `products:read`, `product_variants:read`, `stock:read`, `reports:read` |
| **PURCHASING** | `purchase_requests:create/read`, `purchase_orders:*`, `goods_receipts:create/read/post`, `purchase_invoices:create/read/post`, `supplier_payments:create/read`, `suppliers:*`, `products:read`, `product_variants:read`, `stock:read` |
| **WAREHOUSE** | `stock:read`, `stock_adjustments:create`, `stock_transfers:create/approve`, `stock_opnames:create/approve`, `deliveries:create/read/ship`, `goods_receipts:create/read`, `products:read`, `product_variants:read` |
| **ACCOUNTING** | `accounts:*`, `fiscal_periods:create/update`, `journal_entries:*`, `accounting_settings:*`, `reports:read`, `audit_logs:read`, `customers:read`, `suppliers:read`, `*_invoices:read`, `*_payments:read`, `expenses:*`, `cash_accounts:create/read` |
| **PRODUCTION** | `work_centers:*`, `bill_of_materials:*`, `production_orders:*`, `products:read`, `product_variants:read`, `stock:read` |

---

## 8. Customers

### POST `/customers`

Permission: `customers:create`

**Body:**
```json
{
  "code": "CUST-001",
  "name": "PT Maju Jaya",
  "taxNumber": "9876543210",
  "email": "info@majujaya.com",
  "phone": "021-999999",
  "address": "Jl. Thamrin No. 20",
  "creditLimit": "50000000"
}
```

**Required:** `code`, `name`

### GET `/customers`

**Query:** `page`, `limit`, `sort`, `search`, `status`

### GET `/customers/:id`

### PATCH `/customers/:id`

Permission: `customers:update`

**Body:** Partial update (field mana saja).

### POST `/customers/:id/deactivate`

---

## 9. Suppliers

### POST `/suppliers`

Permission: `suppliers:create`

**Body:**
```json
{
  "code": "SUP-001",
  "name": "PT Supplier Berkah",
  "taxNumber": "1112223334",
  "email": "sales@berkah.com",
  "phone": "021-888888",
  "address": "Jl. Kuningan No. 5"
}
```

**Required:** `code`, `name`

### GET `/suppliers`

**Query:** `page`, `limit`, `sort`, `search`, `status`

### GET `/suppliers/:id`

### PATCH `/suppliers/:id`

Permission: `suppliers:update`

### POST `/suppliers/:id/deactivate`

---

## 10. Product Categories

### POST `/product-categories`

Permission: `products:create`

**Body:**
```json
{
  "code": "ELEC",
  "name": "Electronics",
  "parentId": "uuid"
}
```

**Required:** `code`, `name`

### GET `/product-categories`

**Query:** `search`, `page`, `limit`, `sort`, `status`

**Response:** Paginated categories.

### PATCH `/product-categories/:id`

Permission: `products:update`

**Body:**
```json
{
  "name": "Electronics & Gadgets",
  "parentId": "uuid",
  "status": "active"
}
```

---

## 11. Brands

### POST `/brands`

Permission: `products:create`

**Body:**
```json
{
  "name": "Samsung"
}
```

### GET `/brands`

**Query:** `search`, `page`, `limit`, `sort`

**Response:** Paginated brands.

### GET `/brands/:id`

**Response:** Single brand object.

### PATCH `/brands/:id`

Permission: `products:update`

**Body:**
```json
{
  "name": "Samsung Electronics"
}
```

### DELETE `/brands/:id`

Permission: `products:update`

Menghapus brand jika belum digunakan oleh produk.

**Response:**
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "deleted": true
  }
}
```

---

## 11a. Units

Global master data (satuan / UOM). Header `X-Company-Id` opsional.

### POST `/units`

Permission: `products:create`

**Body:**
```json
{
  "code": "BOX",
  "name": "Box",
  "decimalPlaces": 0
}
```

### GET `/units`

**Query:** `search`, `page`, `limit`, `sort`

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": "fa4f30e2-81ad-4af3-92de-16fbcc3e78c9",
      "code": "PCS",
      "name": "Pieces",
      "decimalPlaces": 0
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 1,
    "totalPages": 1
  }
}
```

### GET `/units/:id`

**Response:** Single unit object.

### PATCH `/units/:id`

Permission: `products:update`

**Body:**
```json
{
  "code": "BOX",
  "name": "Kotak / Box",
  "decimalPlaces": 0
}
```

### DELETE `/units/:id`

Permission: `products:update`

Menghapus unit jika belum digunakan oleh produk atau varian produk.

**Response:**
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "deleted": true
  }
}
```

---

## 11b. Product Types

### GET `/product-types`

Company-scoped master data. Uses header `X-Company-Id`. Returns company types + system defaults (`companyId: null`).

**Query:** `search`, `page`, `limit`, `sort`, `status`, `isStockable`, `isService`, `hasVariants`, `hasBom`

**System defaults seeded:** `simple`, `variable`, `service`, `raw_material`, `finished_good`

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "companyId": null,
      "code": "simple",
      "name": "Simple Product",
      "description": "Standard standalone physical product with stock tracking",
      "isStockable": true,
      "isService": false,
      "hasVariants": false,
      "hasBom": false,
      "status": "active"
    }
  ],
  "meta": { "page": 1, "limit": 20, "total": 1, "totalPages": 1 }
}
```

### POST `/product-types`

Permission: `products:create`

**Body:**
```json
{
  "code": "SPAREPART",
  "name": "Suku Cadang",
  "description": "Komponen pengganti",
  "isStockable": true,
  "isService": false,
  "hasVariants": false,
  "hasBom": false
}
```

**Required:** `code`, `name`

### GET `/product-types/:id`

**Response:** Single product type object.

### PATCH `/product-types/:id`

Permission: `products:update`

**Body (partial):**
```json
{
  "name": "Suku Cadang & Spare Part",
  "description": "Update description",
  "isStockable": true,
  "status": "active"
}
```

> Note: System-default types (`companyId: null`) hanya bisa diubah oleh user dengan role `ADMIN`.

### POST `/product-types/:id/deactivate`

Permission: `products:update`

---

## 12. Taxes

### POST `/taxes`

Permission: `taxes:create`

**Body:**
```json
{
  "code": "PPN",
  "name": "PPN 11%",
  "rate": "11",
  "isInclusive": false
}
```

**Required:** `code`, `name`, `rate`

### GET `/taxes`

**Query:** `page`, `limit`, `sort`, `status`

### PATCH `/taxes/:id`

Permission: `taxes:update`

---

## 13. Products

### POST `/products`

Permission: `products:create`

**Body:**
```json
{
  "code": "PRD-001",
  "name": "Smartphone Galaxy X",
  "description": "Latest smartphone",
  "productType": "variable",
  "categoryId": "uuid",
  "brandId": "uuid",
  "baseUnitId": "uuid",
  "trackBatch": false,
  "trackSerial": true,
  "variants": [
    {
      "sku": "GLX-BLK-128",
      "barcode": "8901234567890",
      "variantName": "Black 128GB",
      "unitId": "uuid",
      "costPrice": "3500000",
      "sellingPrice": "5999000",
      "weightGram": "180"
    }
  ]
}
```

**Required:** `code`, `name`, `productType`, `baseUnitId`

**productType enum:** `simple`, `variable`, `service`, `raw_material`, `finished_good`

### GET `/products`

**Query:** `page`, `limit`, `sort`, `search`, `productType`, `status`

### GET `/products/:id`

**Response:** Product detail dengan variants:

```json
{
  "data": {
    "id": "uuid",
    "code": "PRD-001",
    "name": "Smartphone Galaxy X",
    "productType": "variable",
    "category": { "id": "uuid", "code": "ELEC", "name": "Electronics" },
    "brand": { "id": "uuid", "name": "Samsung" },
    "baseUnit": { "id": "uuid", "code": "PCS", "name": "Pieces" },
    "variants": [
      {
        "id": "uuid",
        "sku": "GLX-BLK-128",
        "variantName": "Black 128GB",
        "sellingPrice": "5999000",
        "costPrice": "3500000",
        "status": "active"
      }
    ],
    "status": "active"
  }
}
```

### PATCH `/products/:id`

Permission: `products:update`

### POST `/products/:id/deactivate`

---

## 14. Product Variants

### POST `/products/:productId/variants`

Permission: `product_variants:create`

**Body:**
```json
{
  "sku": "GLX-WHT-256",
  "barcode": "8901234567891",
  "variantName": "White 256GB",
  "unitId": "uuid",
  "costPrice": "4000000",
  "sellingPrice": "6999000",
  "weightGram": "182"
}
```

**Required:** `sku`

### GET `/product-variants`

**Query:** `page`, `limit`, `sort`, `search`, `status`

### PATCH `/product-variants/:id`

Permission: `product_variants:update`

### POST `/product-variants/:id/deactivate`

---

## 15. Price Lists

### POST `/price-lists`

Permission: `price_lists:create`

**Body:**
```json
{
  "code": "PL-001",
  "name": "Retail Price",
  "currencyCode": "IDR"
}
```

### GET `/price-lists`

**Query:** `search`, `page`, `limit`, `sort`

**Response:** Paginated price lists dengan total items count.

### GET `/price-lists/:id`

**Response:** Price list dengan items:

```json
{
  "data": {
    "id": "uuid",
    "code": "PL-001",
    "name": "Retail Price",
    "currency": { "code": "IDR", "name": "Indonesian Rupiah", "symbol": "Rp" },
    "items": [
      {
        "variantId": "uuid",
        "variant": { "sku": "GLX-BLK-128", "variantName": "Black 128GB" },
        "price": "5999000",
        "minQuantity": "1"
      }
    ]
  }
}
```

### PATCH `/price-lists/:id`

Permission: `price_lists:update`

**Body:**
```json
{
  "code": "PL-001",
  "name": "Retail Price (Updated)",
  "currencyCode": "IDR"
}
```

### DELETE `/price-lists/:id`

Permission: `price_lists:update`

Menghapus price list dan semua item di dalamnya.

**Response:**
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "deleted": true
  }
}
```

### PUT `/price-lists/:id/items`

Permission: `price_lists:update` — Replace semua items

**Body:**
```json
{
  "items": [
    {
      "variantId": "uuid",
      "price": "5999000",
      "minQuantity": "1"
    },
    {
      "variantId": "uuid",
      "price": "5799000",
      "minQuantity": "10"
    }
  ]
}
```

---

## 16. Stock Balances

### GET `/stock-balances`

**Query:** `page`, `limit`, `sort`, `warehouseId`, `variantId`, `search`

**Response:**
```json
{
  "data": [
    {
      "id": "uuid",
      "warehouseId": "uuid",
      "warehouse": { "code": "WH-MAIN", "name": "Main Warehouse" },
      "variantId": "uuid",
      "variant": { "sku": "GLX-BLK-128", "variantName": "Black 128GB", "product": { "code": "PRD-001", "name": "Smartphone Galaxy X" } },
      "quantity": "150",
      "reservedQuantity": "10",
      "batchId": null,
      "batch": null
    }
  ]
}
```

---

## 17. Stock Transactions

### GET `/stock-transactions`

**Query:** `page`, `limit`, `sort`, `warehouseId`, `variantId`, `type`, `from`, `to`

**type enum:** `purchase`, `sale`, `transfer_in`, `transfer_out`, `adjustment`, `production_in`, `production_out`, `return_in`, `return_out`

### POST `/stock-transactions/adjustments`

Permission: `stock_adjustments:create`

**Body:**
```json
{
  "warehouseId": "uuid",
  "variantId": "uuid",
  "quantity": "50",
  "unitCost": "3500000",
  "batchId": "uuid",
  "serialId": "uuid",
  "notes": "Stock adjustment after count"
}
```

---

## 18. Stock Transfers

### POST `/stock-transfers`

Permission: `stock_transfers:create`

**Body:**
```json
{
  "fromWarehouseId": "uuid",
  "toWarehouseId": "uuid",
  "transferDate": "2025-01-15",
  "notes": "Transfer to branch warehouse",
  "items": [
    {
      "variantId": "uuid",
      "quantity": "10"
    }
  ]
}
```

### GET `/stock-transfers`

**Query:** `page`, `limit`, `sort`, `status`

### GET `/stock-transfers/:id`

**Response:** Detail transfer dengan items, warehouse info.

### POST `/stock-transfers/:id/approve`

Status: `draft` → `approved`

### POST `/stock-transfers/:id/ship`

Status: `approved` → `in_transit` (stock keluar dari source warehouse)

### POST `/stock-transfers/:id/complete`

Status: `in_transit` → `completed` (stock masuk ke destination warehouse)

### POST `/stock-transfers/:id/cancel`

---

**State Flow:**
```
draft → approved → in_transit → completed
draft → cancelled
approved → cancelled
```

---

## 19. Stock Opnames

### POST `/stock-opnames`

Permission: `stock_opnames:create`

**Body:**
```json
{
  "warehouseId": "uuid",
  "opnameDate": "2025-01-15",
  "items": [
    { "variantId": "uuid" },
    { "variantId": "uuid2" }
  ]
}
```

### GET `/stock-opnames`

**Query:** `page`, `limit`, `sort`, `status`

### GET `/stock-opnames/:id`

### PUT `/stock-opnames/:id/counts`

Permission: `stock_opnames:create` — Submit hasil hitung

**Body:**
```json
{
  "items": [
    { "variantId": "uuid", "countedQuantity": "148" },
    { "variantId": "uuid2", "countedQuantity": "25" }
  ]
}
```

### POST `/stock-opnames/:id/approve`

Status: `counted` → `approved` (aplikasikan perbedaan ke stock)

### POST `/stock-opnames/:id/cancel`

---

**State Flow:**
```
draft → counted → approved
draft → cancelled
counted → cancelled
```

---

## 20. Quotations

### POST `/quotations`

Permission: `quotations:create`

**Body:**
```json
{
  "customerId": "uuid",
  "branchId": "uuid",
  "quotationDate": "2025-01-15",
  "validUntil": "2025-02-15",
  "notes": "Harga promo bulan Januari",
  "items": [
    {
      "variantId": "uuid",
      "quantity": "5",
      "unitPrice": "5999000",
      "discountAmount": "50000",
      "taxId": "uuid",
      "description": "Smartphone Galaxy X Black 128GB"
    }
  ]
}
```

**Required:** `customerId`, `items` (min 1)

### GET `/quotations`

**Query:** `page`, `limit`, `sort`, `status`, `search`

### GET `/quotations/:id`

**Response:** Detail quotation dengan customer, branch, items (variant info).

### PATCH `/quotations/:id`

Permission: `quotations:update` — Hanya bisa update draft

### POST `/quotations/:id/send`

Status: `draft` → `sent`

### POST `/quotations/:id/accept`

Status: `sent` → `accepted` + otomatis buat Sales Order

### POST `/quotations/:id/reject`

Status: `sent` → `rejected`

### POST `/quotations/:id/cancel`

---

**State Flow:**
```
draft → sent → accepted (→ auto create SO)
          → rejected
          → cancelled
draft → cancelled
```

---

## 21. Sales Orders

### POST `/sales-orders`

Permission: `sales_orders:create`

**Body:**
```json
{
  "customerId": "uuid",
  "branchId": "uuid",
  "quotationId": "uuid",
  "orderDate": "2025-01-15",
  "notes": "Urgent order",
  "items": [
    {
      "variantId": "uuid",
      "quantity": "5",
      "unitPrice": "5999000",
      "discountAmount": "50000",
      "taxId": "uuid"
    }
  ]
}
```

### GET `/sales-orders`

**Query:** `page`, `limit`, `sort`, `status`, `search`

### GET `/sales-orders/:id`

### PATCH `/sales-orders/:id`

Permission: `sales_orders:update` — Hanya draft

### POST `/sales-orders/:id/confirm`

Status: `draft` → `confirmed`

### POST `/sales-orders/:id/cancel`

---

**State Flow:**
```
draft → confirmed → processing → completed
draft → cancelled
confirmed → cancelled
```

---

## 22. Deliveries

### POST `/deliveries`

Permission: `deliveries:create`

**Body:**
```json
{
  "salesOrderId": "uuid",
  "warehouseId": "uuid",
  "deliveryDate": "2025-01-16",
  "items": [
    {
      "variantId": "uuid",
      "quantity": "5",
      "batchId": "uuid",
      "serialId": "uuid"
    }
  ]
}
```

### GET `/deliveries`

**Query:** `page`, `limit`, `sort`, `status`, `search`

### GET `/deliveries/:id`

### POST `/deliveries/:id/pack`

Status: `draft` → `packed`

### POST `/deliveries/:id/ship`

Status: `packed` → `shipped` (stock keluar dari warehouse)

### POST `/deliveries/:id/complete`

Status: `shipped` → `completed`

### POST `/deliveries/:id/cancel`

---

**State Flow:**
```
draft → packed → shipped → completed
draft → cancelled
packed → cancelled
```

---

## 23. Sales Invoices

### POST `/sales-invoices`

Permission: `sales_invoices:create`

**Body:**
```json
{
  "customerId": "uuid",
  "salesOrderId": "uuid",
  "branchId": "uuid",
  "invoiceDate": "2025-01-16",
  "dueDate": "2025-02-16",
  "items": [
    {
      "variantId": "uuid",
      "quantity": "5",
      "unitPrice": "5999000",
      "discountAmount": "50000",
      "taxId": "uuid"
    }
  ]
}
```

### GET `/sales-invoices`

**Query:** `page`, `limit`, `sort`, `status`, `search`

### GET `/sales-invoices/:id`

**Response:** Detail invoice dengan customer, salesOrder, items, customerPayments.

### POST `/sales-invoices/:id/post`

Permission: `sales_invoices:post`
Header: `Idempotency-Key` (optional)

Status: `draft` → `posted` + buat journal entry (debit AR, credit Revenue + Tax)

### POST `/sales-invoices/:id/void`

Permission: `sales_invoices:void`
Header: `Idempotency-Key` (optional)

Status: `posted` → `void` + buat reversal journal

---

**State Flow:**
```
draft → posted → partially_paid → paid
                         → void
```

---

## 24. Customer Payments

### POST `/customer-payments`

Permission: `customer_payments:create`
Header: `Idempotency-Key` (optional)

**Body:**
```json
{
  "customerId": "uuid",
  "invoiceId": "uuid",
  "paymentDate": "2025-01-20",
  "amount": "29995000",
  "paymentMethod": "transfer",
  "referenceNumber": "TRF-20250120-001"
}
```

**Required:** `customerId`, `amount`, `paymentMethod`

### GET `/customer-payments`

**Query:** `page`, `limit`, `sort`

### GET `/customer-payments/:id`

### POST `/customer-payments/:id/void`

Permission: `customer_payments:void`
Header: `Idempotency-Key` (optional)

Buat reversal journal untuk payment yang dipost.

---

## 25. Sales Reports

### GET `/sales-reports/receivables`

Permission: `reports:read`

**Response:**
```json
{
  "data": [
    {
      "customerId": "uuid",
      "customerCode": "CUST-001",
      "customerName": "PT Maju Jaya",
      "outstanding": "29995000"
    }
  ]
}
```

---

## 26. Purchase Requests

### POST `/purchase-requests`

Permission: `purchase_requests:create`

**Body:**
```json
{
  "branchId": "uuid",
  "requestDate": "2025-01-15",
  "items": [
    {
      "variantId": "uuid",
      "quantity": "100",
      "notes": "Urgent stock refill"
    }
  ]
}
```

### GET `/purchase-requests`

**Query:** `page`, `limit`, `sort`, `status`, `search`

### GET `/purchase-requests/:id`

### POST `/purchase-requests/:id/submit`

Status: `draft` → `submitted`

### POST `/purchase-requests/:id/approve`

Status: `submitted` → `approved`

### POST `/purchase-requests/:id/reject`

Status: `submitted` → `rejected`

### POST `/purchase-requests/:id/cancel`

### POST `/purchase-requests/:id/convert`

Permission: `purchase_orders:create`

**Body:**
```json
{
  "supplierId": "uuid"
}
```

Convert purchase request ke purchase order.

---

**State Flow:**
```
draft → submitted → approved (→ convertible ke PO)
                   → rejected
draft → cancelled
submitted → cancelled
```

---

## 27. Purchase Orders

### POST `/purchase-orders`

Permission: `purchase_orders:create`

**Body:**
```json
{
  "supplierId": "uuid",
  "branchId": "uuid",
  "requestId": "uuid",
  "orderDate": "2025-01-15",
  "items": [
    {
      "variantId": "uuid",
      "quantity": "100",
      "unitPrice": "3500000",
      "discountAmount": "100000",
      "taxId": "uuid"
    }
  ]
}
```

### GET `/purchase-orders`

**Query:** `page`, `limit`, `sort`, `status`, `search`

### GET `/purchase-orders/:id`

### PATCH `/purchase-orders/:id`

Permission: `purchase_orders:update` — Hanya draft

### POST `/purchase-orders/:id/submit`

Status: `draft` → `submitted`

### POST `/purchase-orders/:id/approve`

Status: `submitted` → `approved`

### POST `/purchase-orders/:id/cancel`

---

**State Flow:**
```
draft → submitted → approved → partially_received → received
draft → cancelled
submitted → cancelled
approved → cancelled
```

---

## 28. Goods Receipts

### POST `/goods-receipts`

Permission: `goods_receipts:create`

**Body:**
```json
{
  "purchaseOrderId": "uuid",
  "warehouseId": "uuid",
  "receiptDate": "2025-01-20",
  "items": [
    {
      "variantId": "uuid",
      "quantity": "50",
      "unitCost": "3500000",
      "batchId": "uuid",
      "serialId": "uuid"
    }
  ]
}
```

### GET `/goods-receipts`

**Query:** `page`, `limit`, `sort`, `status`, `search`

### GET `/goods-receipts/:id`

### POST `/goods-receipts/:id/post`

Permission: `goods_receipts:post`
Header: `Idempotency-Key` (optional)

Status: `draft` → `posted`
Efek: stock meningkat, journal entry (debit Inventory, credit GR/IR), update PO status.

### POST `/goods-receipts/:id/cancel`

---

**State Flow:**
```
draft → posted
draft → cancelled
```

---

## 29. Purchase Invoices

### POST `/purchase-invoices`

Permission: `purchase_invoices:create`

**Body:**
```json
{
  "supplierId": "uuid",
  "purchaseOrderId": "uuid",
  "supplierInvoiceNumber": "INV-SUP-001",
  "invoiceDate": "2025-01-20",
  "dueDate": "2025-03-20",
  "items": [
    {
      "variantId": "uuid",
      "quantity": "50",
      "unitPrice": "3500000",
      "discountAmount": "50000",
      "taxId": "uuid"
    }
  ]
}
```

### GET `/purchase-invoices`

**Query:** `page`, `limit`, `sort`, `status`, `search`

### GET `/purchase-invoices/:id`

### POST `/purchase-invoices/:id/post`

Permission: `purchase_invoices:post`
Header: `Idempotency-Key` (optional)

Status: `draft` → `posted` + journal entry (debit GR/IR, debit Tax, credit AP)

### POST `/purchase-invoices/:id/void`

Permission: `purchase_invoices:void`
Header: `Idempotency-Key` (optional)

---

**State Flow:**
```
draft → posted → partially_paid → paid
                         → void
```

---

## 30. Supplier Payments

### POST `/supplier-payments`

Permission: `supplier_payments:create`
Header: `Idempotency-Key` (optional)

**Body:**
```json
{
  "supplierId": "uuid",
  "invoiceId": "uuid",
  "paymentDate": "2025-02-01",
  "amount": "175000000",
  "paymentMethod": "transfer",
  "referenceNumber": "TRF-SUP-001"
}
```

### GET `/supplier-payments`

**Query:** `page`, `limit`, `sort`

### GET `/supplier-payments/:id`

### POST `/supplier-payments/:id/void`

Header: `Idempotency-Key` (optional)

---

## 31. Purchase Reports

### GET `/purchase-reports/payables`

Permission: `reports:read`

**Response:**
```json
{
  "data": [
    {
      "supplierId": "uuid",
      "supplierCode": "SUP-001",
      "supplierName": "PT Supplier Berkah",
      "outstanding": "175000000"
    }
  ]
}
```

---

## 32. Chart of Accounts

### POST `/chart-of-accounts`

Permission: `accounts:create`

**Body:**
```json
{
  "accountCode": "1-1100",
  "accountName": "Cash on Hand",
  "accountType": "asset",
  "parentId": "uuid",
  "isHeader": false
}
```

**Required:** `accountCode`, `accountName`, `accountType`

**accountType enum:** `asset`, `liability`, `equity`, `revenue`, `expense`, `cost_of_goods_sold`

### GET `/chart-of-accounts`

**Query:** `type` (filter by accountType), `activeOnly` (`"true"`)

### PATCH `/chart-of-accounts/:id`

Permission: `accounts:update`

---

## 33. Fiscal Periods

### POST `/fiscal-periods`

Permission: `fiscal_periods:create`

**Body:**
```json
{
  "name": "2025",
  "startDate": "2025-01-01",
  "endDate": "2025-12-31"
}
```

### GET `/fiscal-periods`

### POST `/fiscal-periods/:id/close`

Status: `open` → `closed`

### POST `/fiscal-periods/:id/open`

Status: `closed` → `open`

---

## 34. Journal Entries

### POST `/journal-entries`

Permission: `journal_entries:create`

**Body:**
```json
{
  "journalDate": "2025-01-15",
  "description": "Pembelian ATK",
  "referenceType": "expense",
  "referenceId": "uuid",
  "lines": [
    {
      "accountId": "uuid",
      "debit": "500000",
      "credit": null,
      "description": "Pembelian ATK kantor"
    },
    {
      "accountId": "uuid",
      "debit": null,
      "credit": "500000",
      "description": "Pembayaran tunai"
    }
  ]
}
```

**Required:** `journalDate`, `lines` (min 2, harus balance)

**Rule:** Setiap line harus punya `debit` ATAU `credit` (bukan keduanya). Total debit harus sama dengan total credit.

### GET `/journal-entries`

**Query:** `page`, `limit`, `sort`, `status`, `from`, `to`

### GET `/journal-entries/:id`

**Response:** Detail journal dengan lines (termasuk account info), fiscalPeriod.

### POST `/journal-entries/:id/post`

Permission: `journal_entries:post`
Header: `Idempotency-Key` (optional)

Status: `draft` → `posted`

### POST `/journal-entries/:id/void`

Permission: `journal_entries:void`
Header: `Idempotency-Key` (optional)

Status: `posted` → `void` + buat reversal journal.

---

**State Flow:**
```
draft → posted → void
```

---

## 35. Accounting Settings

### GET `/accounting-settings`

**Response:**
```json
{
  "data": {
    "companyId": "uuid",
    "arAccountId": "uuid",
    "apAccountId": "uuid",
    "revenueAccountId": "uuid",
    "taxAccountId": "uuid",
    "cogsAccountId": "uuid",
    "inventoryAccountId": "uuid",
    "cashAccountId": "uuid",
    "grIrAccountId": "uuid"
  }
}
```

### PUT `/accounting-settings`

Permission: `accounting_settings:update`

**Body:** Semua field optional. Hanya field yang dikirim yang akan diupdate.

```json
{
  "arAccountId": "uuid",
  "cashAccountId": "uuid"
}
```

---

## 36. Expenses

### POST `/expenses`

Permission: `expenses:create`

**Body:**
```json
{
  "accountId": "uuid",
  "branchId": "uuid",
  "expenseDate": "2025-01-15",
  "description": "Pembelian ATK kantor bulanan",
  "amount": "500000"
}
```

**Required:** `accountId`, `description`, `amount`

### GET `/expenses`

**Query:** `page`, `limit`, `sort`, `status`, `search`

### GET `/expenses/:id`

### POST `/expenses/:id/post`

Permission: `expenses:post`
Header: `Idempotency-Key` (optional)

Status: `draft` → `posted` + journal entry (debit expense account, credit cash account)

### POST `/expenses/:id/void`

Permission: `expenses:void`
Header: `Idempotency-Key` (optional)

Status: `posted` → `void` + reversal journal

---

**State Flow:**
```
draft → posted → void
```

---

## 37. Cash Accounts

### POST `/cash-accounts`

Permission: `cash_accounts:create`

**Body:**
```json
{
  "accountId": "uuid",
  "code": "CASH-001",
  "name": "Kas Kantor",
  "accountType": "cash"
}
```

**Required:** `accountId`, `code`, `name`

**accountType enum:** `cash`, `bank`

### GET `/cash-accounts`

**Query:** `page`, `limit`, `sort`, `search`

### GET `/cash-accounts/:id`

---

## 38. Accounting Reports

### GET `/reports/trial-balance`

Permission: `reports:read`

**Query:** `date` (ISO date, optional, default: today)

**Response:**
```json
{
  "data": {
    "asOf": "2025-01-31",
    "rows": [
      {
        "accountId": "uuid",
        "accountCode": "1-1100",
        "accountName": "Cash on Hand",
        "accountType": "asset",
        "totalDebit": "1000000",
        "totalCredit": "500000",
        "balance": "500000"
      }
    ],
    "grandTotalDebit": "5000000",
    "grandTotalCredit": "5000000",
    "balanced": true
  }
}
```

### GET `/reports/general-ledger`

Permission: `reports:read`

**Query:** `accountId` (required), `from`, `to`

**Response:**
```json
{
  "data": {
    "accountId": "uuid",
    "accountCode": "1-1100",
    "rows": [
      {
        "journalNumber": "JE-2025-00001",
        "journalDate": "2025-01-15",
        "description": "Pembelian ATK",
        "debit": "500000",
        "credit": "0",
        "balance": "500000"
      }
    ]
  }
}
```

---

## 39. Work Centers

### POST `/work-centers`

Permission: `work_centers:create`

**Body:**
```json
{
  "code": "WC-001",
  "name": "Assembly Line A",
  "hourlyCost": "150000"
}
```

### GET `/work-centers`

**Query:** `page`, `limit`, `sort`, `status`, `search`

### GET `/work-centers/:id`

### PUT `/work-centers/:id`

Permission: `work_centers:update`

**Body:**
```json
{
  "name": "Assembly Line A - Upgraded",
  "hourlyCost": "175000",
  "status": "active"
}
```

---

## 40. Bill of Materials

### POST `/bill-of-materials`

Permission: `bill_of_materials:create`

**Body:**
```json
{
  "finishedVariantId": "uuid",
  "version": "1",
  "outputQuantity": "10",
  "items": [
    {
      "materialVariantId": "uuid",
      "quantity": "50",
      "scrapPercent": "5"
    },
    {
      "materialVariantId": "uuid2",
      "quantity": "100",
      "scrapPercent": "2"
    }
  ]
}
```

**Required:** `finishedVariantId`, `outputQuantity`, `items` (min 1)

**outputQuantity:** Berapa unit finished goods yang dihasilkan dari kombinasi material ini.

### GET `/bill-of-materials`

**Query:** `page`, `limit`, `sort`, `search`, `activeOnly` (`"true"`)

### GET `/bill-of-materials/:id`

**Response:**
```json
{
  "data": {
    "id": "uuid",
    "finishedVariant": { "id": "uuid", "sku": "FG-001", "variantName": "Finished Product A" },
    "version": "1",
    "outputQuantity": "10",
    "isActive": true,
    "items": [
      {
        "id": "uuid",
        "materialVariant": { "id": "uuid", "sku": "RM-001", "costPrice": "50000" },
        "quantity": "50",
        "scrapPercent": "5"
      }
    ]
  }
}
```

### POST `/bill-of-materials/:id/deactivate`

### POST `/bill-of-materials/:id/reactivate`

---

## 41. Production Orders

### POST `/production-orders`

Permission: `production_orders:create`

**Body:**
```json
{
  "bomId": "uuid",
  "warehouseId": "uuid",
  "quantity": "100",
  "plannedDate": "2025-01-20"
}
```

Material quantities akan dihitung otomatis berdasarkan BOM dan quantity.

### GET `/production-orders`

**Query:** `page`, `limit`, `sort`, `status`, `search`

### GET `/production-orders/:id`

**Response:**
```json
{
  "data": {
    "id": "uuid",
    "orderNumber": "MO-2025-00001",
    "bom": { "id": "uuid", "version": "1" },
    "warehouse": { "code": "WH-MAIN", "name": "Main Warehouse" },
    "quantity": "100",
    "plannedDate": "2025-01-20",
    "status": "draft",
    "materials": [
      {
        "materialVariant": { "sku": "RM-001", "variantName": "Raw Material A", "costPrice": "50000" },
        "plannedQuantity": "5000",
        "usedQuantity": "0"
      }
    ],
    "outputs": []
  }
}
```

### POST `/production-orders/:id/plan`

Status: `draft` → `planned`

### POST `/production-orders/:id/consume`

Permission: `production_orders:update`

**Body:**
```json
{
  "items": [
    {
      "materialVariantId": "uuid",
      "usedQuantity": "2500"
    },
    {
      "materialVariantId": "uuid2",
      "usedQuantity": "5100"
    }
  ]
}

Status: `draft` → `in_progress` + stock keluar (production_out)

### POST `/production-orders/:id/complete`

Status: `in_progress` → `completed`
Efek: stock finished goods masuk (production_in), hitung unit cost berdasarkan material cost.

### POST `/production-orders/:id/cancel`

---

**State Flow:**
```
draft → planned → in_progress → completed
draft → cancelled
planned → cancelled
```

---

## 42. Approval Workflows

### POST `/approval-workflows`

Permission: `approval_workflows:create`

**Body:**
```json
{
  "documentType": "purchase_orders",
  "name": "PO Manager Approval",
  "steps": [
    {
      "roleId": "uuid",
      "minimumApprovals": 1
    },
    {
      "roleId": "uuid2",
      "minimumApprovals": 2
    }
  ]
}
```

**Required:** `documentType`, `name`, `steps` (min 1)

**documentType yang umum:** `quotations`, `sales_orders`, `purchase_requests`, `purchase_orders`, `stock_transfers`, `production_orders`

### GET `/approval-workflows`

**Query:** `page`, `limit`, `sort`, `documentType`, `search`

### GET `/approval-workflows/:id`

**Response:**
```json
{
  "data": {
    "id": "uuid",
    "documentType": "purchase_orders",
    "name": "PO Manager Approval",
    "isActive": true,
    "steps": [
      {
        "stepNumber": 1,
        "minimumApprovals": 1,
        "role": { "code": "MANAGER", "name": "Manager" }
      },
      {
        "stepNumber": 2,
        "minimumApprovals": 2,
        "role": { "code": "DIRECTOR", "name": "Director" }
      }
    ]
  }
}
```

### PUT `/approval-workflows/:id`

Permission: `approval_workflows:update`

**Body:**
```json
{
  "isActive": false,
  "steps": [
    { "roleId": "uuid", "minimumApprovals": 1 }
  ]
}
```

Catatan: Steps tidak bisa diupdate selama ada pending approval requests.

---

## 43. Approval Requests

### POST `/approval-requests`

Permission: `approval_requests:create`

**Body:**
```json
{
  "documentType": "purchase_orders",
  "documentId": "uuid",
  "workflowId": "uuid"
}
```

### GET `/approval-requests`

**Query:** `page`, `limit`, `sort`, `documentType`, `status`

### GET `/approval-requests/:id`

**Response:**
```json
{
  "data": {
    "id": "uuid",
    "workflow": { "name": "PO Manager Approval", "documentType": "purchase_orders" },
    "documentType": "purchase_orders",
    "documentId": "uuid",
    "currentStep": 1,
    "status": "pending",
    "requestedBy": "uuid",
    "requestedAt": "2025-01-15T10:30:00.000Z",
    "approvalActions": []
  }
}
```

### POST `/approval-requests/:id/approve`

Permission: `approval_requests:approve`

**Body:**
```json
{
  "notes": "Approved, budget available"
}
```

Validasi:
1. User harus punya role yang sesuai dengan step saat ini
2. User tidak boleh approve dua kali di step yang sama
3. Jika minimum approvals tercapai → advance ke step berikutnya
4. Jika semua step selesai → status = `approved`

### POST `/approval-requests/:id/reject`

Permission: `approval_requests:approve`

**Body:**
```json
{
  "notes": "Budget tidak cukup"
}
```

Status langsung → `rejected`.

### POST `/approval-requests/:id/cancel`

Status: `pending` → `cancelled`

---

**State Flow:**
```
pending → approved (setelah semua step terpenuhi)
pending → rejected (kapan saja saat pending)
pending → cancelled
```

---

## 44. Audit Logs

### GET `/audit-logs`

Permission: `audit_logs:read`

**Query:** `page`, `limit`, `sort`, `tableName`, `recordId`, `userId`, `from`, `to`

**Response:**
```json
{
  "data": [
    {
      "id": "uuid",
      "companyId": "uuid",
      "userId": "uuid",
      "tableName": "quotations",
      "recordId": "uuid",
      "action": "insert",
      "oldData": null,
      "newData": { "quotationNumber": "QT-2025-00001", "status": "draft", "totalAmount": "29995000" },
      "ipAddress": "127.0.0.1",
      "createdAt": "2025-01-15T10:30:00.000Z"
    }
  ]
}
```

---

# Workflow Lengkap

## Order to Cash

```
1. POST /quotations              → buat quotation (draft)
2. POST /quotations/:id/send     → draft → sent
3. POST /quotations/:id/accept   → sent → accepted + auto SO
4. POST /sales-orders/:id/confirm → draft → confirmed
5. POST /deliveries              → buat delivery
6. POST /deliveries/:id/ship     → stock keluar
7. POST /sales-invoices          → buat invoice
8. POST /sales-invoices/:id/post → posted + journal AR
9. POST /customer-payments       → terima bayaran
```

## Procure to Pay

```
1. POST /purchase-requests       → buat request (draft)
2. POST /purchase-requests/:id/submit  → draft → submitted
3. POST /purchase-requests/:id/approve → submitted → approved
4. POST /purchase-requests/:id/convert → convert ke PO
5. POST /purchase-orders/:id/submit    → draft → submitted
6. POST /purchase-orders/:id/approve   → submitted → approved
7. POST /goods-receipts           → terima barang
8. POST /goods-receipts/:id/post  → stock masuk + journal
9. POST /purchase-invoices        → terima invoice supplier
10. POST /purchase-invoices/:id/post → posted + journal AP
11. POST /supplier-payments       → bayar supplier
```

## Manufacture to Stock

```
1. POST /bill-of-materials       → definisi BOM
2. POST /production-orders       → buat production order dari BOM
3. POST /production-orders/:id/plan  → draft → planned
4. POST /production-orders/:id/consume → konsumsi material
5. POST /production-orders/:id/complete → finished goods masuk stock
```

## Stock Transfer

```
1. POST /stock-transfers         → buat transfer
2. POST /stock-transfers/:id/approve   → draft → approved
3. POST /stock-transfers/:id/ship      → stock keluar dari source
4. POST /stock-transfers/:id/complete  → stock masuk ke destination
```

## Approval Workflow

```
1. POST /approval-workflows      → definisi workflow
2. POST /approval-requests       → submit dokumen untuk approval
3. POST /approval-requests/:id/approve  → approver approve
4. Semua step selesai → status approved → dokumen bisa diproses
```

---

# Changelog

## v0.1.1 (2026-09-02)

### Bug Fixes

1. **CompanyGuard — Load Global Roles saat SkipCompany**
   - Sebelumnya: `@SkipCompany()` menghasilkan permissions kosong, menyebabkan `POST /companies` selalu `FORBIDDEN`
   - Sekarang: Load global roles (ADMIN) dari database saat `skipCompany=true`, sehingga permission check berjalan benar
   - File: `src/common/guards/company.guard.ts`

2. **CompaniesService.create — Auto-assign User ke Company**
   - Sebelumnya: Membuat company tidak otomatis assign pembuat sebagai anggota
   - Sekarang: Otomatis membuat `UserCompany` (isDefault: true) + assign role `ADMIN` ke pembuat
   - File: `src/companies/companies.service.ts`

3. **Companies Controller — SkipCompany Decorator**
   - Sebelumnya: `POST /companies` dan `GET /companies` memerlukan `X-Company-Id` header (chicken-and-egg problem)
   - Sekarang: Kedua endpoint menggunakan `@SkipCompany()`, bisa diakses tanpa company context
   - File: `src/companies/companies.controller.ts`

4. **Package.json — Dev Script**
   - Menambahkan shortcut `npm run dev` (aliases `start:dev`)

### Documentation Updates

- Menambahkan section **Default Credentials** dan **Quick Start** di API_DOCS.md
- Update response format `POST /auth/login` (menambahkan field `companies`)
- Update response format `GET /auth/me` (menambahkan field `user`, `companies`, `roles`, `permissions`)
- Update section Companies dengan penjelasan `@SkipCompany()` dan auto-assign behavior
- Menambahkan catatan tentang penggunaan `X-Company-Id` header
