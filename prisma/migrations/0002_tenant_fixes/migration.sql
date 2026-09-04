-- Tenant isolation fixes and platform extensions.
-- 1. product_variants becomes company-scoped (PRD: same SKU allowed in different
--    companies, unique within one company).
-- 2. user_roles composite PK replaced so company_id can be NULL (global roles).
-- 3. stock_balances surrogate PK; balance key uses NULLS NOT DISTINCT unique
--    index so optional location/batch columns key correctly.
-- 4. New tables: document_sequences, idempotency_keys, company_account_settings.
-- 5. Extra indexes for company + status filtered queries.

BEGIN;

ALTER TABLE product_variants
    ADD COLUMN company_id UUID NOT NULL DEFAULT gen_random_uuid() REFERENCES companies(id);

UPDATE product_variants pv
SET company_id = p.company_id
FROM products p
WHERE p.id = pv.product_id;

ALTER TABLE product_variants ALTER COLUMN company_id DROP DEFAULT;

ALTER TABLE product_variants DROP CONSTRAINT product_variants_sku_key;
ALTER TABLE product_variants DROP CONSTRAINT product_variants_barcode_key;
ALTER TABLE product_variants ADD UNIQUE (company_id, sku);
ALTER TABLE product_variants ADD UNIQUE (company_id, barcode);
CREATE INDEX idx_variants_company ON product_variants(company_id);

ALTER TABLE user_roles DROP CONSTRAINT user_roles_pkey;
ALTER TABLE user_roles ADD COLUMN id UUID PRIMARY KEY DEFAULT gen_random_uuid();
ALTER TABLE user_roles ALTER COLUMN company_id DROP NOT NULL;
CREATE UNIQUE INDEX uq_user_roles_nulls_not_distinct
    ON user_roles(user_id, role_id, company_id) NULLS NOT DISTINCT;

ALTER TABLE stock_balances DROP CONSTRAINT stock_balances_pkey;
ALTER TABLE stock_balances ADD COLUMN id UUID PRIMARY KEY DEFAULT gen_random_uuid();
ALTER TABLE stock_balances ALTER COLUMN location_id DROP NOT NULL;
ALTER TABLE stock_balances ALTER COLUMN batch_id DROP NOT NULL;
CREATE UNIQUE INDEX uq_stock_balances_key
    ON stock_balances(warehouse_id, location_id, variant_id, batch_id) NULLS NOT DISTINCT;
CREATE INDEX idx_stock_balances_warehouse_variant
    ON stock_balances(warehouse_id, variant_id);

CREATE TABLE document_sequences (
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    doc_type VARCHAR(20) NOT NULL,
    year INTEGER NOT NULL,
    last_number INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (company_id, doc_type, year)
);

CREATE TABLE idempotency_keys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    key VARCHAR(100) NOT NULL,
    endpoint VARCHAR(200) NOT NULL,
    request_hash VARCHAR(64),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (company_id, key)
);

CREATE TABLE company_account_settings (
    company_id UUID PRIMARY KEY REFERENCES companies(id) ON DELETE CASCADE,
    ar_account_id UUID REFERENCES chart_of_accounts(id),
    ap_account_id UUID REFERENCES chart_of_accounts(id),
    revenue_account_id UUID REFERENCES chart_of_accounts(id),
    tax_account_id UUID REFERENCES chart_of_accounts(id),
    cogs_account_id UUID REFERENCES chart_of_accounts(id),
    inventory_account_id UUID REFERENCES chart_of_accounts(id),
    cash_account_id UUID REFERENCES chart_of_accounts(id),
    gr_ir_account_id UUID REFERENCES chart_of_accounts(id)
);

CREATE INDEX idx_sales_orders_company_status ON sales_orders(company_id, status);
CREATE INDEX idx_purchase_orders_company_status ON purchase_orders(company_id, status);
CREATE INDEX idx_quotations_company_status ON quotations(company_id, status);
CREATE INDEX idx_deliveries_company_status ON deliveries(company_id, status);
CREATE INDEX idx_goods_receipts_company_status ON goods_receipts(company_id, status);
CREATE INDEX idx_journal_entries_company_status ON journal_entries(company_id, status);
CREATE INDEX idx_journal_lines_entry ON journal_entry_lines(journal_entry_id);
CREATE INDEX idx_stock_transactions_reference ON stock_transactions(company_id, reference_type, reference_id);

COMMIT;
