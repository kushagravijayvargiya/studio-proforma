import Database from 'better-sqlite3';

const db = new Database('database.sqlite');

db.exec(`
  CREATE TABLE IF NOT EXISTS customers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cfn TEXT,
    legal_name TEXT NOT NULL,
    address TEXT,
    postal_code TEXT,
    country TEXT,
    email TEXT,
    hardcopy TEXT,
    partners TEXT,
    wbs TEXT,
    wbs_otc TEXT
  );

  CREATE TABLE IF NOT EXISTS dbr_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    partner TEXT NOT NULL DEFAULT 'PIICOMM',
    month TEXT NOT NULL,
    year TEXT NOT NULL,
    fg_sow_po TEXT,
    invoice_number TEXT,
    customer_name TEXT NOT NULL,
    description TEXT,
    part_sku TEXT,
    qty REAL,
    unit_price REAL,
    total REAL,
    notes TEXT,
    approval_date TEXT,
    mat TEXT,
    car TEXT,
    legal_name TEXT,
    service_level TEXT,
    line_item_description TEXT,
    wbs_code TEXT,
    period_month TEXT,
    csv_year TEXT,
    qty_2 REAL,
    telus_unit_price REAL,
    telus_total REAL
  );

  CREATE TABLE IF NOT EXISTS dbr_months_status (
    partner TEXT NOT NULL DEFAULT 'PIICOMM',
    month TEXT NOT NULL,
    year TEXT NOT NULL,
    is_locked INTEGER DEFAULT 0,
    PRIMARY KEY (partner, month, year)
  );

  CREATE TABLE IF NOT EXISTS partners (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    mat_code_otc TEXT,
    mat_code_mrc TEXT
  );

  CREATE TABLE IF NOT EXISTS partner_services (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    partner_id INTEGER NOT NULL,
    line_item_description TEXT NOT NULL,
    sku TEXT,
    cost_type TEXT CHECK(cost_type IN ('MRC', 'OTC')),
    FOREIGN KEY(partner_id) REFERENCES partners(id) ON DELETE CASCADE
  );
`);

// Migrations
try { 
  const tableInfo = db.prepare("PRAGMA table_info(partner_services)").all() as any[];
  const hasServiceName = tableInfo.some(col => col.name === 'service_name');
  if (hasServiceName) {
    db.exec('ALTER TABLE partner_services RENAME COLUMN service_name TO line_item_description;');
  }
} catch (e) {}
try { db.exec('ALTER TABLE partner_services ADD COLUMN sku TEXT;'); } catch (e) {}
try { db.exec('ALTER TABLE dbr_entries ADD COLUMN partner TEXT DEFAULT "PIICOMM";'); } catch (e) {}
try { 
  const tableInfo = db.prepare("PRAGMA table_info(dbr_months_status)").all() as any[];
  const hasPartner = tableInfo.some(col => col.name === 'partner');
  if (!hasPartner) {
    db.exec('DROP TABLE dbr_months_status;');
    db.exec(`
      CREATE TABLE dbr_months_status (
        partner TEXT DEFAULT 'PIICOMM',
        month TEXT,
        year TEXT,
        is_locked INTEGER DEFAULT 0,
        PRIMARY KEY (partner, month, year)
      );
    `);
  }
} catch (e) {}
try { db.exec('ALTER TABLE dbr_entries ADD COLUMN wbs_code TEXT;'); } catch (e) {}
try { db.exec('ALTER TABLE dbr_entries ADD COLUMN period_month TEXT;'); } catch (e) {}
try { db.exec('ALTER TABLE dbr_entries ADD COLUMN csv_year TEXT;'); } catch (e) {}
try { db.exec('ALTER TABLE dbr_entries ADD COLUMN qty_2 REAL;'); } catch (e) {}
try { db.exec('ALTER TABLE dbr_entries ADD COLUMN telus_unit_price REAL;'); } catch (e) {}
try { db.exec('ALTER TABLE dbr_entries ADD COLUMN telus_total REAL;'); } catch (e) {}

try {
  db.exec(`
    UPDATE dbr_entries 
    SET 
      qty_2 = COALESCE(qty_2, qty),
      telus_unit_price = COALESCE(telus_unit_price, unit_price),
      telus_total = COALESCE(telus_total, COALESCE(qty_2, qty) * COALESCE(telus_unit_price, unit_price))
    WHERE telus_total IS NULL OR qty_2 IS NULL OR telus_unit_price IS NULL;
  `);
} catch (e) {
  console.error('Migration failed:', e);
}

try { db.exec('ALTER TABLE customers ADD COLUMN partners TEXT;'); } catch (e) {}
try { db.exec('ALTER TABLE customers ADD COLUMN wbs TEXT;'); } catch (e) {}
try { db.exec('ALTER TABLE customers ADD COLUMN wbs_otc TEXT;'); } catch (e) {}

export default db;
