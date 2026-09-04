import { existsSync, readFileSync } from 'fs';
import * as path from 'path';
import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';

function loadEnvFile(): void {
  const envPath = path.join(__dirname, '..', '.env');
  if (!existsSync(envPath)) return;
  for (const line of readFileSync(envPath, 'utf-8').split('\n')) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"\n]*)"?\s*$/);
    if (match && !process.env[match[1]]) {
      process.env[match[1]] = match[2];
    }
  }
}

loadEnvFile();

const prisma = new PrismaClient();

const PERMISSIONS: Array<[string, string]> = [
  ['companies:create', 'Create companies'],
  ['companies:update', 'Update companies'],
  ['branches:create', 'Create branches'],
  ['branches:update', 'Update branches'],
  ['warehouses:create', 'Create warehouses'],
  ['warehouses:update', 'Update warehouses'],
  ['users:create', 'Create users'],
  ['users:read', 'Read users'],
  ['users:update', 'Update users'],
  ['roles:read', 'Read roles'],
  ['products:create', 'Create products'],
  ['products:read', 'Read products'],
  ['products:update', 'Update products'],
  ['product_variants:create', 'Create product variants'],
  ['product_variants:read', 'Read product variants'],
  ['product_variants:update', 'Update product variants'],
  ['taxes:create', 'Create taxes'],
  ['taxes:update', 'Update taxes'],
  ['price_lists:create', 'Create price lists'],
  ['price_lists:update', 'Update price lists'],
  ['customers:create', 'Create customers'],
  ['customers:read', 'Read customers'],
  ['customers:update', 'Update customers'],
  ['suppliers:create', 'Create suppliers'],
  ['suppliers:read', 'Read suppliers'],
  ['suppliers:update', 'Update suppliers'],
  ['stock:read', 'Read stock'],
  ['stock_adjustments:create', 'Create stock adjustments'],
  ['stock_transfers:create', 'Create stock transfers'],
  ['stock_transfers:approve', 'Approve and process stock transfers'],
  ['stock_opnames:create', 'Create stock opnames'],
  ['stock_opnames:approve', 'Approve stock opnames'],
  ['quotations:create', 'Create quotations'],
  ['quotations:read', 'Read quotations'],
  ['quotations:update', 'Update quotations'],
  ['sales_orders:create', 'Create sales orders'],
  ['sales_orders:read', 'Read sales orders'],
  ['sales_orders:update', 'Update sales orders'],
  ['sales_orders:approve', 'Approve sales orders'],
  ['deliveries:create', 'Create deliveries'],
  ['deliveries:read', 'Read deliveries'],
  ['deliveries:ship', 'Ship deliveries'],
  ['sales_invoices:create', 'Create sales invoices'],
  ['sales_invoices:read', 'Read sales invoices'],
  ['sales_invoices:post', 'Post sales invoices'],
  ['sales_invoices:void', 'Void sales invoices'],
  ['customer_payments:create', 'Create customer payments'],
  ['customer_payments:read', 'Read customer payments'],
  ['customer_payments:void', 'Void customer payments'],
  ['purchase_requests:create', 'Create purchase requests'],
  ['purchase_requests:read', 'Read purchase requests'],
  ['purchase_requests:approve', 'Approve purchase requests'],
  ['purchase_orders:create', 'Create purchase orders'],
  ['purchase_orders:read', 'Read purchase orders'],
  ['purchase_orders:update', 'Update purchase orders'],
  ['purchase_orders:approve', 'Approve purchase orders'],
  ['goods_receipts:create', 'Create goods receipts'],
  ['goods_receipts:read', 'Read goods receipts'],
  ['goods_receipts:post', 'Post goods receipts'],
  ['goods_receipts:void', 'Void goods receipts'],
  ['purchase_invoices:create', 'Create purchase invoices'],
  ['purchase_invoices:read', 'Read purchase invoices'],
  ['purchase_invoices:post', 'Post purchase invoices'],
  ['purchase_invoices:void', 'Void purchase invoices'],
  ['supplier_payments:create', 'Create supplier payments'],
  ['supplier_payments:read', 'Read supplier payments'],
  ['supplier_payments:void', 'Void supplier payments'],
  ['accounts:create', 'Create accounts'],
  ['accounts:read', 'Read accounts'],
  ['accounts:update', 'Update accounts'],
  ['fiscal_periods:create', 'Create fiscal periods'],
  ['fiscal_periods:update', 'Update fiscal periods'],
  ['journal_entries:create', 'Create journal entries'],
  ['journal_entries:read', 'Read journal entries'],
  ['journal_entries:post', 'Post journal entries'],
  ['journal_entries:void', 'Void journal entries'],
  ['accounting_settings:read', 'Read accounting settings'],
  ['accounting_settings:update', 'Update accounting settings'],
  ['reports:read', 'Read reports'],
  ['audit_logs:read', 'Read audit logs'],
  ['work_centers:create', 'Create work centers'],
  ['work_centers:read', 'Read work centers'],
  ['work_centers:update', 'Update work centers'],
  ['bill_of_materials:create', 'Create bill of materials'],
  ['bill_of_materials:read', 'Read bill of materials'],
  ['bill_of_materials:update', 'Update bill of materials'],
  ['production_orders:create', 'Create production orders'],
  ['production_orders:read', 'Read production orders'],
  ['production_orders:update', 'Update production orders'],
  ['expenses:create', 'Create expenses'],
  ['expenses:read', 'Read expenses'],
  ['expenses:post', 'Post expenses'],
  ['expenses:void', 'Void expenses'],
  ['cash_accounts:create', 'Create cash accounts'],
  ['cash_accounts:read', 'Read cash accounts'],
  ['approval_workflows:create', 'Create approval workflows'],
  ['approval_workflows:read', 'Read approval workflows'],
  ['approval_workflows:update', 'Update approval workflows'],
  ['approval_requests:create', 'Create approval requests'],
  ['approval_requests:read', 'Read approval requests'],
  ['approval_requests:approve', 'Approve approval requests'],
];

const ROLE_PERMISSIONS: Record<string, string[]> = {
  MANAGER: [
    'reports:read',
    'sales_orders:approve',
    'purchase_requests:approve',
    'purchase_orders:approve',
    'stock_transfers:approve',
    'stock_opnames:approve',
    'users:read',
    'approval_workflows:create', 'approval_workflows:read', 'approval_workflows:update',
    'approval_requests:create', 'approval_requests:read', 'approval_requests:approve',
  ],
  SALES: [
    'quotations:create', 'quotations:read', 'quotations:update',
    'sales_orders:create', 'sales_orders:read', 'sales_orders:update',
    'deliveries:create', 'deliveries:read', 'deliveries:ship',
    'sales_invoices:create', 'sales_invoices:read', 'sales_invoices:post', 'sales_invoices:void',
    'customer_payments:create', 'customer_payments:read',
    'customers:read', 'customers:create', 'customers:update',
    'products:read', 'product_variants:read',
    'stock:read', 'reports:read',
  ],
  PURCHASING: [
    'purchase_requests:create', 'purchase_requests:read',
    'purchase_orders:create', 'purchase_orders:read', 'purchase_orders:update',
    'goods_receipts:create', 'goods_receipts:read', 'goods_receipts:post',
    'purchase_invoices:create', 'purchase_invoices:read', 'purchase_invoices:post',
    'supplier_payments:create', 'supplier_payments:read',
    'suppliers:read', 'suppliers:create', 'suppliers:update',
    'products:read', 'product_variants:read',
    'stock:read',
  ],
  WAREHOUSE: [
    'stock:read',
    'stock_adjustments:create',
    'stock_transfers:create', 'stock_transfers:approve',
    'stock_opnames:create', 'stock_opnames:approve',
    'deliveries:create', 'deliveries:read', 'deliveries:ship',
    'goods_receipts:create', 'goods_receipts:read',
    'products:read', 'product_variants:read',
  ],
  ACCOUNTING: [
    'accounts:create', 'accounts:read', 'accounts:update',
    'fiscal_periods:create', 'fiscal_periods:update',
    'journal_entries:create', 'journal_entries:read', 'journal_entries:post', 'journal_entries:void',
    'accounting_settings:read', 'accounting_settings:update',
    'reports:read', 'audit_logs:read',
    'customers:read', 'suppliers:read',
    'sales_invoices:read', 'purchase_invoices:read',
    'customer_payments:read', 'supplier_payments:read',
    'expenses:create', 'expenses:read', 'expenses:post', 'expenses:void',
    'cash_accounts:create', 'cash_accounts:read',
  ],
  PRODUCTION: [
    'work_centers:create', 'work_centers:read', 'work_centers:update',
    'bill_of_materials:create', 'bill_of_materials:read', 'bill_of_materials:update',
    'production_orders:create', 'production_orders:read', 'production_orders:update',
    'products:read', 'product_variants:read',
    'stock:read',
  ],
};

const DEMO_ACCOUNTS: Array<[string, string, string, boolean]> = [
  ['1-0000', 'Aset', 'asset', true],
  ['1-1100', 'Kas', 'asset', false],
  ['1-1200', 'Bank BCA', 'asset', false],
  ['1-1210', 'Bank Mandiri', 'asset', false],
  ['1-1300', 'Piutang Usaha', 'asset', false],
  ['1-1400', 'Persediaan Barang', 'asset', false],
  ['1-1500', 'Persediaan Dalam Proses', 'asset', false],
  ['1-1600', 'Uang Muka Pembelian', 'asset', false],
  ['1-1700', 'Peralatan Kantor', 'asset', false],
  ['1-1800', 'Akumulasi Penyusutan', 'asset', false],
  ['2-0000', 'Liabilitas', 'liability', true],
  ['2-2100', 'Hutang Usaha', 'liability', false],
  ['2-2200', 'Hutang Pajak (PPN)', 'liability', false],
  ['2-2300', 'GR/IR Clearing', 'liability', false],
  ['2-2400', 'Hutang Gaji', 'liability', false],
  ['2-2500', 'Hutang Bank', 'liability', false],
  ['3-0000', 'Ekuitas', 'equity', true],
  ['3-3100', 'Modal Disetor', 'equity', false],
  ['3-3200', 'Labis Ditahan', 'equity', false],
  ['4-0000', 'Pendapatan', 'revenue', true],
  ['4-4000', 'Pendapatan Penjualan', 'revenue', false],
  ['4-4100', 'Pendapatan Jasa', 'revenue', false],
  ['4-4200', 'Potongan Penjualan', 'revenue', false],
  ['5-0000', 'Harga Pokok Penjualan', 'cost_of_goods_sold', true],
  ['5-5000', 'HPP - Barang', 'cost_of_goods_sold', false],
  ['5-5100', 'HPP - Jasa', 'cost_of_goods_sold', false],
  ['6-0000', 'Beban', 'expense', true],
  ['6-6100', 'Beban Gaji & Tunjangan', 'expense', false],
  ['6-6200', 'Beban Sewa', 'expense', false],
  ['6-6300', 'Beban Listrik & Air', 'expense', false],
  ['6-6400', 'Beban Telepon & Internet', 'expense', false],
  ['6-6500', 'Beban ATK & Operasional', 'expense', false],
  ['6-6600', 'Beban Penyusutan', 'expense', false],
  ['6-6700', 'Beban Perawatan', 'expense', false],
  ['6-6800', 'Beban Asuransi', 'expense', false],
  ['6-6900', 'Beban Lain-lain', 'expense', false],
];

async function main(): Promise<void> {
  await prisma.currency.upsert({
    where: { code: 'IDR' },
    update: {},
    create: { code: 'IDR', name: 'Indonesian Rupiah', symbol: 'Rp', decimalPlaces: 0 },
  });

  for (const [code, name, decimals] of [
    ['PCS', 'Pieces', 0],
    ['KG', 'Kilogram', 3],
    ['LTR', 'Liter', 3],
    ['BOX', 'Box', 0],
    ['SET', 'Set', 0],
    ['PACK', 'Pack', 0],
    ['BTG', 'Batang', 0],
    ['MTR', 'Meter', 3],
    ['CM', 'Centimeter', 3],
    ['UNIT', 'Unit', 0],
    ['ROLL', 'Roll', 0],
    ['KLG', 'Kilogram', 3],
    ['GLN', 'Galon', 3],
    ['BTL', 'Botol', 0],
    ['KRT', 'Kardus', 0],
  ] as const) {
    await prisma.unit.upsert({
      where: { code },
      update: {},
      create: { code, name, decimalPlaces: decimals },
    });
  }

  for (const [code, name, description, isStockable, isService, hasVariants, hasBom] of [
    ['simple', 'Simple Product', 'Standard standalone physical product with stock tracking', true, false, false, false],
    ['variable', 'Variable Product', 'Product with multiple variants (attributes, sizes, colors)', true, false, true, false],
    ['service', 'Service / Jasa', 'Non-physical service without inventory stock tracking', false, true, false, false],
    ['raw_material', 'Raw Material', 'Material consumed during production manufacturing', true, false, false, false],
    ['finished_good', 'Finished Good', 'Manufactured product produced from Bill of Materials (BOM)', true, false, false, true],
  ] as const) {
    const existing = await prisma.productType.findFirst({
      where: { companyId: null, code },
    });
    if (!existing) {
      await prisma.productType.create({
        data: {
          companyId: null,
          code,
          name,
          description,
          isStockable,
          isService,
          hasVariants,
          hasBom,
        },
      });
    }
  }

  const permissionRecords = new Map<string, { id: string }>();
  for (const [code, name] of PERMISSIONS) {
    const permission = await prisma.permission.upsert({
      where: { code },
      update: { name },
      create: { code, name },
    });
    permissionRecords.set(code, permission);
  }

  const roles: Record<string, { id: string }> = {};
  for (const [code, name, description] of [
    ['ADMIN', 'Administrator', 'Full access across all companies'],
    ['MANAGER', 'Manager', 'Approvals and reports'],
    ['SALES', 'Sales User', 'Sales documents'],
    ['PURCHASING', 'Purchasing User', 'Purchasing documents'],
    ['WAREHOUSE', 'Warehouse User', 'Stock operations'],
    ['ACCOUNTING', 'Accountant', 'Accounting and journals'],
    ['PRODUCTION', 'Production User', 'Production orders'],
  ] as const) {
    roles[code] = await prisma.role.upsert({
      where: { code },
      update: { name, description },
      create: { code, name, description },
    });
  }

  await prisma.rolePermission.deleteMany({ where: { roleId: roles.ADMIN.id } });
  await prisma.rolePermission.createMany({
    data: Array.from(permissionRecords.values()).map((permission) => ({
      roleId: roles.ADMIN.id,
      permissionId: permission.id,
    })),
  });

  for (const [roleCode, permissionCodes] of Object.entries(ROLE_PERMISSIONS)) {
    const role = roles[roleCode];
    if (!role) continue;
    await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    await prisma.rolePermission.createMany({
      data: permissionCodes
        .map((code) => permissionRecords.get(code))
        .filter((permission): permission is { id: string } => Boolean(permission))
        .map((permission) => ({ roleId: role.id, permissionId: permission.id })),
      skipDuplicates: true,
    });
  }

  const adminUsername = process.env.ADMIN_USERNAME ?? 'admin';
  const adminEmail = process.env.ADMIN_EMAIL ?? 'admin@example.com';
  const adminPassword = process.env.ADMIN_INITIAL_PASSWORD;
  if (!adminPassword) {
    throw new Error('ADMIN_INITIAL_PASSWORD must be set to seed the admin user');
  }

  const passwordHash = await argon2.hash(adminPassword);
  const admin = await prisma.user.upsert({
    where: { username: adminUsername },
    update: { passwordHash },
    create: { username: adminUsername, email: adminEmail, passwordHash, fullName: 'System Administrator' },
  });

  const existingAdminRole = await prisma.userRole.findFirst({
    where: { userId: admin.id, roleId: roles.ADMIN.id, companyId: null },
  });
  if (!existingAdminRole) {
    await prisma.userRole.create({
      data: { userId: admin.id, roleId: roles.ADMIN.id, companyId: null },
    });
  }

  if (process.env.DEMO_SEED === 'true') {
    const passwordHash = await argon2.hash('Password123!');

    const company = await prisma.company.upsert({
      where: { code: 'SINAR' },
      update: {},
      create: {
        code: 'SINAR',
        name: 'PT Sinar Elektronik Indonesia',
        legalName: 'PT Sinar Elektronik Indonesia Tbk',
        taxNumber: '01.234.567.8-901.000',
        email: 'info@sinar-elektronik.co.id',
        phone: '(021) 555-0100',
        address: 'Jl. Raya Bogor Km 30, No. 55, Jakarta Timur 13760',
        currencyCode: 'IDR',
      },
    });

    await prisma.userCompany.upsert({
      where: { userId_companyId: { userId: admin.id, companyId: company.id } },
      update: {},
      create: { userId: admin.id, companyId: company.id, isDefault: true },
    });

    await prisma.userRole.upsert({
      where: { userId_roleId_companyId: { userId: admin.id, roleId: roles.ADMIN.id, companyId: company.id } },
      update: {},
      create: { userId: admin.id, roleId: roles.ADMIN.id, companyId: company.id },
    });

    const demoUsers = [
      { username: 'budi.sales', email: 'budi@sinar-elektronik.co.id', fullName: 'Budi Santoso', role: 'SALES' },
      { username: 'ani purchasing', email: 'ani@sinar-elektronik.co.id', fullName: 'Ani Wijaya', role: 'PURCHASING' },
      { username: 'dedi.wh', email: 'dedi@sinar-elektronik.co.id', fullName: 'Dedi Kurniawan', role: 'WAREHOUSE' },
      { username: 'sari.acc', email: 'sari@sinar-elektronik.co.id', fullName: 'Sari Dewi', role: 'ACCOUNTING' },
      { username: 'rudi.prod', email: 'rudi@sinar-elektronik.co.id', fullName: 'Rudi Pratama', role: 'PRODUCTION' },
    ];

    for (const u of demoUsers) {
      const user = await prisma.user.upsert({
        where: { username: u.username },
        update: {},
        create: { username: u.username, email: u.email, passwordHash, fullName: u.fullName },
      });
      await prisma.userCompany.upsert({
        where: { userId_companyId: { userId: user.id, companyId: company.id } },
        update: {},
        create: { userId: user.id, companyId: company.id, isDefault: true },
      });
      const role = roles[u.role];
      if (role) {
        await prisma.userRole.upsert({
          where: { userId_roleId_companyId: { userId: user.id, roleId: role.id, companyId: company.id } },
          update: {},
          create: { userId: user.id, roleId: role.id, companyId: company.id },
        });
      }
    }

    const accountIds: Record<string, string> = {};
    for (const [accountCode, accountName, accountType, isHeader] of DEMO_ACCOUNTS) {
      const account = await prisma.chartOfAccount.upsert({
        where: { companyId_accountCode: { companyId: company.id, accountCode } },
        update: { accountName },
        create: { companyId: company.id, accountCode, accountName, accountType, isHeader },
      });
      accountIds[accountCode] = account.id;
    }

    await prisma.companyAccountSetting.upsert({
      where: { companyId: company.id },
      update: {
        arAccountId: accountIds['1-1300'],
        apAccountId: accountIds['2-2100'],
        revenueAccountId: accountIds['4-4000'],
        taxAccountId: accountIds['2-2200'],
        cogsAccountId: accountIds['5-5000'],
        inventoryAccountId: accountIds['1-1400'],
        cashAccountId: accountIds['1-1100'],
        grIrAccountId: accountIds['2-2300'],
      },
      create: {
        companyId: company.id,
        arAccountId: accountIds['1-1300'],
        apAccountId: accountIds['2-2100'],
        revenueAccountId: accountIds['4-4000'],
        taxAccountId: accountIds['2-2200'],
        cogsAccountId: accountIds['5-5000'],
        inventoryAccountId: accountIds['1-1400'],
        cashAccountId: accountIds['1-1100'],
        grIrAccountId: accountIds['2-2300'],
      },
    });

    const year = new Date().getUTCFullYear();
    await prisma.fiscalPeriod.upsert({
      where: { companyId_name: { companyId: company.id, name: String(year) } },
      update: {},
      create: {
        companyId: company.id,
        name: String(year),
        startDate: new Date(Date.UTC(year, 0, 1)),
        endDate: new Date(Date.UTC(year, 11, 31)),
        status: 'open',
      },
    });

    const branchHQ = await prisma.branch.upsert({
      where: { companyId_code: { companyId: company.id, code: 'HQ' } },
      update: {},
      create: {
        companyId: company.id, code: 'HQ', name: 'Kantor Pusat',
        address: 'Jl. Raya Bogor Km 30, No. 55, Jakarta Timur',
        phone: '(021) 555-0100', email: 'hq@sinar-elektronik.co.id',
      },
    });

    const branchSurabaya = await prisma.branch.upsert({
      where: { companyId_code: { companyId: company.id, code: 'SBY' } },
      update: {},
      create: {
        companyId: company.id, code: 'SBY', name: 'Cabang Surabaya',
        address: 'Jl. Raya Darmo No. 123, Surabaya 60264',
        phone: '(031) 555-0200', email: 'surabaya@sinar-elektronik.co.id',
      },
    });

    await prisma.branch.upsert({
      where: { companyId_code: { companyId: company.id, code: 'MED' } },
      update: {},
      create: {
        companyId: company.id, code: 'MED', name: 'Cabang Medan',
        address: 'Jl. Jend. Gatot Subroto No. 45, Medan 20152',
        phone: '(061) 555-0300', email: 'medan@sinar-elektronik.co.id',
      },
    });

    const whMain = await prisma.warehouse.upsert({
      where: { companyId_code: { companyId: company.id, code: 'WH-HQ' } },
      update: {},
      create: {
        companyId: company.id, branchId: branchHQ.id,
        code: 'WH-HQ', name: 'Gudang Utama Jakarta',
        address: 'Jl. Raya Bogor Km 30, Gudang A, Jakarta Timur',
        locations: {
          create: [
            { code: 'A-01', name: 'Rak A-01 (Elektronik)' },
            { code: 'A-02', name: 'Rak A-02 (Aksesoris)' },
            { code: 'B-01', name: 'Rak B-01 (Spare Parts)' },
            { code: 'B-02', name: 'Rak B-02 (Finish Goods)' },
          ],
        },
      },
    });

    const whSurabaya = await prisma.warehouse.upsert({
      where: { companyId_code: { companyId: company.id, code: 'WH-SBY' } },
      update: {},
      create: {
        companyId: company.id, branchId: branchSurabaya.id,
        code: 'WH-SBY', name: 'Gudang Surabaya',
        address: 'Jl. Raya Darmo Gudang B, Surabaya',
        locations: {
          create: [
            { code: 'S-01', name: 'Rak S-01' },
            { code: 'S-02', name: 'Rak S-02' },
          ],
        },
      },
    });

    await prisma.tax.upsert({
      where: { companyId_code: { companyId: company.id, code: 'PPN' } },
      update: {},
      create: { companyId: company.id, code: 'PPN', name: 'PPN 11%', rate: 11, isInclusive: false },
    });

    await prisma.tax.upsert({
      where: { companyId_code: { companyId: company.id, code: 'PPN-INCL' } },
      update: {},
      create: { companyId: company.id, code: 'PPN-INCL', name: 'PPN 11% (Inklusif)', rate: 11, isInclusive: true },
    });

    const cats: Record<string, string> = {};
    for (const [code, name] of [
      ['ELEC', 'Elektronik'],
      ['HP', 'Handphone & Tablet'],
      ['LAPTOP', 'Laptop & Notebook'],
      ['AKS', 'Aksesoris Komputer'],
      ['FURN', 'Furniture Kantor'],
      ['PRINT', 'Printer & Scanner'],
      ['NET', 'Networking'],
      ['CCTV', 'CCTV & Security'],
      ['SPARE', 'Spare Parts'],
      ['OFFICE', 'Perlengkapan Kantor'],
    ] as const) {
      const cat = await prisma.productCategory.upsert({
        where: { companyId_code: { companyId: company.id, code } },
        update: { name },
        create: { companyId: company.id, code, name },
      });
      cats[code] = cat.id;
    }

    const brands: Record<string, string> = {};
    for (const name of [
      'Samsung', 'ASUS', 'Lenovo', 'HP', 'Epson',
      'Logitech', 'Dell', 'Acer', 'Apple', 'Xiaomi',
      'TP-Link', 'Hikvision', 'Brother', 'Canon', 'Sony',
    ]) {
      const brand = await prisma.brand.upsert({
        where: { companyId_name: { companyId: company.id, name } },
        update: {},
        create: { companyId: company.id, name },
      });
      brands[name] = brand.id;
    }

    const pcsUnit = await prisma.unit.findUnique({ where: { code: 'PCS' } });
    const kgUnit = await prisma.unit.findUnique({ where: { code: 'KG' } });
    const boxUnit = await prisma.unit.findUnique({ where: { code: 'BOX' } });
    const setUnit = await prisma.unit.findUnique({ where: { code: 'SET' } });
    const unitUnit = await prisma.unit.findUnique({ where: { code: 'UNIT' } });
    const packUnit = await prisma.unit.findUnique({ where: { code: 'PACK' } });

    const productDefs = [
      { code: 'HP-SAM-A55', name: 'Samsung Galaxy A55 5G', brand: 'Samsung', cat: 'HP', unit: pcsUnit!.id, trackSerial: true, variants: [
        { sku: 'HP-SAM-A55-128B', name: 'Galaxy A55 128GB Black', cost: 4200000, sell: 5499000, barcode: '8806095350001' },
        { sku: 'HP-SAM-A55-128W', name: 'Galaxy A55 128GB White', cost: 4200000, sell: 5499000, barcode: '8806095350002' },
        { sku: 'HP-SAM-A55-256B', name: 'Galaxy A55 256GB Black', cost: 4800000, sell: 6299000, barcode: '8806095350003' },
      ]},
      { code: 'HP-XIA-R14', name: 'Xiaomi Redmi 14C', brand: 'Xiaomi', cat: 'HP', unit: pcsUnit!.id, trackSerial: true, variants: [
        { sku: 'HP-XIA-R14-128B', name: 'Redmi 14C 128GB Black', cost: 1500000, sell: 1999000, barcode: '6941812753001' },
        { sku: 'HP-XIA-R14-128G', name: 'Redmi 14C 128GB Green', cost: 1500000, sell: 1999000, barcode: '6941812753002' },
      ]},
      { code: 'LP-ASU-V16', name: 'ASUS VivoBook 16', brand: 'ASUS', cat: 'LAPTOP', unit: pcsUnit!.id, trackSerial: true, variants: [
        { sku: 'LP-ASU-V16-I5', name: 'VivoBook 16 i5-1335U/8GB/512GB', cost: 8500000, sell: 10999000, barcode: '4711387680001' },
        { sku: 'LP-ASU-V16-I7', name: 'VivoBook 16 i7-1355U/16GB/512GB', cost: 11000000, sell: 13999000, barcode: '4711387680002' },
      ]},
      { code: 'LP-LEN-I14', name: 'Lenovo IdeaPad Slim 14', brand: 'Lenovo', cat: 'LAPTOP', unit: pcsUnit!.id, trackSerial: true, variants: [
        { sku: 'LP-LEN-I14-R5', name: 'IdeaPad 14 R5-7530U/8GB/512GB', cost: 7200000, sell: 9499000, barcode: '1956012345601' },
      ]},
      { code: 'LP-ACR-A315', name: 'Acer Aspire 3 A315', brand: 'Acer', cat: 'LAPTOP', unit: pcsUnit!.id, trackSerial: true, variants: [
        { sku: 'LP-ACR-A315-N4', name: 'Aspire 3 N4500/8GB/256GB', cost: 4800000, sell: 6299000, barcode: '4711123456001' },
      ]},
      { code: 'PR-EPL-L32', name: 'Epson L3210 Printer', brand: 'Epson', cat: 'PRINT', unit: pcsUnit!.id, trackSerial: true, variants: [
        { sku: 'PR-EPL-L32-STD', name: 'L3210 Standard', cost: 3200000, sell: 4199000, barcode: '8806095400001' },
      ]},
      { code: 'PR-BRO-D27', name: 'Brother DCP-T220', brand: 'Brother', cat: 'PRINT', unit: pcsUnit!.id, trackSerial: true, variants: [
        { sku: 'PR-BRO-D27-STD', name: 'DCP-T220 Standard', cost: 2600000, sell: 3499000, barcode: '4977766722001' },
      ]},
      { code: 'MS-LOG-M33', name: 'Logitech M330 Silent Mouse', brand: 'Logitech', cat: 'AKS', unit: pcsUnit!.id, variants: [
        { sku: 'MS-LOG-M33-BK', name: 'M330 Black', cost: 180000, sell: 299000, barcode: '5099206078001' },
        { sku: 'MS-LOG-M33-GR', name: 'M330 Grey', cost: 180000, sell: 299000, barcode: '5099206078002' },
      ]},
      { code: 'KB-LOG-K12', name: 'Logitech K120 Keyboard', brand: 'Logitech', cat: 'AKS', unit: pcsUnit!.id, variants: [
        { sku: 'KB-LOG-K12-BK', name: 'K120 USB Black', cost: 95000, sell: 179000, barcode: '5099206065001' },
      ]},
      { code: 'MS-LOG-G10', name: 'Logitech G102 Mouse Gaming', brand: 'Logitech', cat: 'AKS', unit: pcsUnit!.id, variants: [
        { sku: 'MS-LOG-G10-BK', name: 'G102 Black', cost: 190000, sell: 349000, barcode: '5099206095001' },
        { sku: 'MS-LOG-G10-WH', name: 'G102 White', cost: 190000, sell: 349000, barcode: '5099206095002' },
      ]},
      { code: 'NW-TP-C60', name: 'TP-Link Archer C60 Router', brand: 'TP-Link', cat: 'NET', unit: pcsUnit!.id, variants: [
        { sku: 'NW-TP-C60-BK', name: 'Archer C60 Black', cost: 350000, sell: 549000, barcode: '6935364070001' },
      ]},
      { code: 'NW-TP-T2U', name: 'TP-Link TL-WA850RE Extender', brand: 'TP-Link', cat: 'NET', unit: pcsUnit!.id, variants: [
        { sku: 'NW-TP-WA8', name: 'TL-WA850RE', cost: 180000, sell: 299000, barcode: '6935364080001' },
      ]},
      { code: 'CCTV-HK-4CH', name: 'Hikvision DS-7604NI-K1/4P DVR', brand: 'Hikvision', cat: 'CCTV', unit: pcsUnit!.id, trackSerial: true, variants: [
        { sku: 'CCTV-HK-4CH-S', name: 'DVR 4CH + 4 Cam', cost: 2200000, sell: 3499000, barcode: '6954582123401' },
      ]},
      { code: 'DM-HP-E24', name: 'HP E243m Monitor 24"', brand: 'HP', cat: 'ELEC', unit: pcsUnit!.id, trackSerial: true, variants: [
        { sku: 'DM-HP-E24-SV', name: 'HP E243m Silver', cost: 2800000, sell: 3699000, barcode: '1952012345001' },
      ]},
      { code: 'DM-DEL-24', name: 'Dell P2422H Monitor 24"', brand: 'Dell', cat: 'ELEC', unit: pcsUnit!.id, trackSerial: true, variants: [
        { sku: 'DM-DEL-24-BK', name: 'Dell P2422H', cost: 2900000, sell: 3899000, barcode: '8841163456001' },
      ]},
      { code: 'FR-MK-ERG', name: 'Meja Kerja Ergonomis', brand: 'Lenovo', cat: 'FURN', unit: pcsUnit!.id, variants: [
        { sku: 'FR-MK-ERG-120', name: 'Meja 120x60cm', cost: 800000, sell: 1499000, barcode: '0010010010001' },
        { sku: 'FR-MK-ERG-140', name: 'Meja 140x70cm', cost: 1000000, sell: 1899000, barcode: '0010010010002' },
      ]},
      { code: 'FR-KR-ERG', name: 'Kursi Ergonomis Kantor', brand: 'Lenovo', cat: 'FURN', unit: pcsUnit!.id, variants: [
        { sku: 'FR-KR-ERG-BK', name: 'Kursi Ergonomis Hitam', cost: 1200000, sell: 2199000, barcode: '0010010020001' },
      ]},
      { code: 'SP-SAM-BAT', name: 'Baterai Samsung Original', brand: 'Samsung', cat: 'SPARE', unit: pcsUnit!.id, variants: [
        { sku: 'SP-SAM-BAT-A55', name: 'Baterai Galaxy A55', cost: 120000, sell: 249000, barcode: '8806095500001' },
      ]},
      { code: 'OF-KRT-A4', name: 'Kertas A4 70gsm', brand: 'Canon', cat: 'OFFICE', unit: boxUnit!.id, variants: [
        { sku: 'OF-KRT-A4-5RL', name: 'Kertas A4 5 Rim', cost: 75000, sell: 125000, barcode: '0020020010001' },
        { sku: 'OF-KRT-A4-10RL', name: 'Kertas A4 10 Rim', cost: 140000, sell: 235000, barcode: '0020020010002' },
      ]},
    ];

    const variantIds: string[] = [];
    for (const pd of productDefs) {
      const product = await prisma.product.upsert({
        where: { companyId_code: { companyId: company.id, code: pd.code } },
        update: {},
        create: {
          companyId: company.id,
          code: pd.code,
          name: pd.name,
          baseUnitId: pd.unit,
          categoryId: cats[pd.cat],
          brandId: brands[pd.brand],
          productType: pd.variants.length > 1 ? 'variable' : 'simple',
          trackSerial: pd.trackSerial ?? false,
        },
      });

      for (const v of pd.variants) {
        const variant = await prisma.productVariant.upsert({
          where: { companyId_sku: { companyId: company.id, sku: v.sku } },
          update: {},
          create: {
            productId: product.id,
            companyId: company.id,
            unitId: pd.unit,
            sku: v.sku,
            variantName: v.name,
            barcode: v.barcode,
            costPrice: v.cost,
            sellingPrice: v.sell,
          },
        });
        variantIds.push(variant.id);

        const locRow = await prisma.warehouseLocation.findFirst({ where: { warehouseId: whMain.id } });
        const stockQty = Math.floor(Math.random() * 50) + 10;
        await prisma.stockBalance.create({
          data: {
            warehouseId: whMain.id,
            locationId: locRow?.id,
            variantId: variant.id,
            quantity: stockQty,
          },
        }).catch(() => {});
      }
    }

    const customers = [
      { code: 'C-001', name: 'PT Maju Bersama', email: 'procurement@maju-bersama.co.id', phone: '(021) 555-1001', address: 'Jl. Sudirman Kav. 52-53, Jakarta Selatan', limit: '500000000' },
      { code: 'C-002', name: 'CV Teknik Sejati', email: 'order@tekniksejati.com', phone: '(021) 555-1002', address: 'Jl. Mangga Besar VIII No. 10, Jakarta Barat', limit: '200000000' },
      { code: 'C-003', name: 'PT Cahaya Abadi', email: 'purchasing@cahayaabadi.co.id', phone: '(031) 555-2001', address: 'Jl. Pemuda No. 33, Surabaya', limit: '300000000' },
      { code: 'C-004', name: 'Toko Elektronik Jaya', email: 'info@tokoelektronikjaya.co.id', phone: '(021) 555-1003', address: 'Jl. Pintu Besar Selatan No. 15, Jakarta Barat', limit: '100000000' },
      { code: 'C-005', name: 'PT Digital Nusantara', email: 'ops@digitalnusantara.co.id', phone: '(021) 555-1004', address: 'Jl. Kuningan Barat No. 22, Jakarta Selatan', limit: '750000000' },
      { code: 'C-006', name: 'CV Mitra Komputer', email: 'sales@mitrakomputer.com', phone: '(022) 555-3001', address: 'Jl. Buah Batu No. 108, Bandung', limit: '150000000' },
      { code: 'C-007', name: 'PT Global Solusi', email: 'info@globalsolusi.co.id', phone: '(061) 555-4001', address: 'Jl. Gatot Subroto No. 78, Medan', limit: '250000000' },
      { code: 'C-008', name: 'Toko Komputer Merdeka', email: 'order@komputermerdeka.co.id', phone: '(024) 555-5001', address: 'Jl. Pandanaran No. 50, Semarang', limit: '100000000' },
    ];

    const customerIds: string[] = [];
    for (const c of customers) {
      const cust = await prisma.customer.upsert({
        where: { companyId_code: { companyId: company.id, code: c.code } },
        update: {},
        create: {
          companyId: company.id,
          code: c.code,
          name: c.name,
          email: c.email,
          phone: c.phone,
          address: c.address,
          creditLimit: c.limit,
        },
      });
      customerIds.push(cust.id);
    }

    const suppliers = [
      { code: 'S-001', name: 'PT Samsung Electronics Indonesia', email: 'trade@samsung.com', phone: '(021) 555-9001', address: 'Jl. Casablanca Raya Kav. 88, Jakarta Selatan' },
      { code: 'S-002', name: 'PT Asus Indonesia', email: 'b2b@asus.co.id', phone: '(021) 555-9002', address: 'Jl. Danau Sunter Utara Blok B7/B8, Jakarta Utara' },
      { code: 'S-003', name: 'PT Lenovo Indonesia', email: 'distribution@lenovo.com', phone: '(021) 555-9003', address: 'The Tower, Jl. Jend. Sudirman Kav. 52-53, Jakarta' },
      { code: 'S-004', name: 'PT Epson Indonesia', email: 'sales@epson.co.id', phone: '(021) 555-9004', address: 'Jl. Mega Kuningan Barat Blok E4-7, Jakarta Selatan' },
      { code: 'S-005', name: 'PT Logitech Asia Pacific', email: 'apac@logitech.com', phone: '(021) 555-9005', address: 'One Raffles Place, Tower 2, Singapore' },
      { code: 'S-006', name: 'PT Datascrip', email: 'order@datascrip.co.id', phone: '(021) 555-9006', address: 'Jl. Buncit Raya No. 22, Jakarta Selatan' },
      { code: 'S-007', name: 'PT Link Net (First Media)', email: 'corporate@linknet.co.id', phone: '(021) 555-9007', address: 'Wisma Bank Danamon, Jl. Imam Bonjol No. 66, Jakarta' },
    ];

    for (const s of suppliers) {
      await prisma.supplier.upsert({
        where: { companyId_code: { companyId: company.id, code: s.code } },
        update: {},
        create: {
          companyId: company.id,
          code: s.code,
          name: s.name,
          email: s.email,
          phone: s.phone,
          address: s.address,
        },
      });
    }

    await prisma.priceList.upsert({
      where: { companyId_code: { companyId: company.id, code: 'PL-RETAIL' } },
      update: {},
      create: {
        companyId: company.id,
        code: 'PL-RETAIL',
        name: 'Harga Retail',
        currencyCode: 'IDR',
      },
    });

    await prisma.priceList.upsert({
      where: { companyId_code: { companyId: company.id, code: 'PL-WHOLE' } },
      update: {},
      create: {
        companyId: company.id,
        code: 'PL-WHOLE',
        name: 'Harga Grosir (Min. 5 pcs)',
        currencyCode: 'IDR',
      },
    });

    await prisma.priceList.upsert({
      where: { companyId_code: { companyId: company.id, code: 'PL-RESLR' } },
      update: {},
      create: {
        companyId: company.id,
        code: 'PL-RESLR',
        name: 'Harga Reseller',
        currencyCode: 'IDR',
      },
    });

    await prisma.cashAccount.upsert({
      where: { companyId_code: { companyId: company.id, code: 'CASH-HQ' } },
      update: {},
      create: {
        companyId: company.id,
        accountId: accountIds['1-1100'],
        code: 'CASH-HQ',
        name: 'Kas Kantor Pusat',
        accountType: 'cash',
      },
    });

    await prisma.cashAccount.upsert({
      where: { companyId_code: { companyId: company.id, code: 'BCA-BIZ' } },
      update: {},
      create: {
        companyId: company.id,
        accountId: accountIds['1-1200'],
        code: 'BCA-BIZ',
        name: 'Bank BCA Corporate',
        accountType: 'bank',
      },
    });

    await prisma.cashAccount.upsert({
      where: { companyId_code: { companyId: company.id, code: 'MANDIRI' } },
      update: {},
      create: {
        companyId: company.id,
        accountId: accountIds['1-1210'],
        code: 'MANDIRI',
        name: 'Bank Mandiri Bisnis',
        accountType: 'bank',
      },
    });

    console.log(`Demo company: ${company.id}`);
    console.log(`Branches: HQ=${branchHQ.id}, SBY=${branchSurabaya.id}`);
    console.log(`Warehouses: WH-HQ=${whMain.id}, WH-SBY=${whSurabaya.id}`);
    console.log(`Products: ${productDefs.length} products seeded`);
    console.log(`Customers: ${customers.length} seeded`);
    console.log(`Suppliers: ${suppliers.length} seeded`);
  }

  console.log(`Seed complete. Admin user: ${admin.username}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
