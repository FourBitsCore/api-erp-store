-- ProductType master data (0003_product_types)
CREATE TABLE IF NOT EXISTS product_types (
    id              UUID           PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id      UUID           REFERENCES companies(id),
    code            VARCHAR(50)    NOT NULL,
    name            VARCHAR(100)   NOT NULL,
    description     TEXT,
    is_stockable    BOOLEAN        NOT NULL DEFAULT TRUE,
    is_service      BOOLEAN        NOT NULL DEFAULT FALSE,
    has_variants    BOOLEAN        NOT NULL DEFAULT FALSE,
    has_bom         BOOLEAN        NOT NULL DEFAULT FALSE,
    status          VARCHAR(20)    NOT NULL DEFAULT 'active',
    created_at      TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    UNIQUE (company_id, code)
);

-- Link products to product_types via product_type_id (nullable, keeps legacy product_type string)
ALTER TABLE products
    ADD COLUMN IF NOT EXISTS product_type_id UUID REFERENCES product_types(id);

CREATE INDEX IF NOT EXISTS idx_product_types_company ON product_types(company_id);
CREATE INDEX IF NOT EXISTS idx_products_product_type ON products(product_type_id);

-- Trigger to keep products/updated_at fresh
CREATE OR REPLACE FUNCTION trg_product_types_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_product_types_updated_at ON product_types;
CREATE TRIGGER trg_product_types_updated_at
    BEFORE UPDATE ON product_types
    FOR EACH ROW
    EXECUTE FUNCTION trg_product_types_updated_at();