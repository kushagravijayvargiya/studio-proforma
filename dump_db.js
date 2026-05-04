const Database = require('better-sqlite3');
const db = new Database('database.sqlite');

console.log('--- Partners ---');
const partners = db.prepare('SELECT name, mat_code_otc, mat_code_mrc FROM partners').all();
console.log(JSON.stringify(partners, null, 2));

console.log('\n--- DBR Entries (Sample) ---');
const entries = db.prepare('SELECT partner, mat, telus_total, line_item_description FROM dbr_entries LIMIT 10').all();
console.log(JSON.stringify(entries, null, 2));
