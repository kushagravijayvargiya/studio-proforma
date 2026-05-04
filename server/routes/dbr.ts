import express from 'express';
import db from '../db';
import { validateDbrEntry } from '../utils/validation';
import { applyMappingRules } from '../utils/mapping';

const router = express.Router();

router.get('/months', (req, res) => {
  const months = db.prepare(`
    SELECT DISTINCT e.partner, e.month, e.year, COALESCE(s.is_locked, 0) as is_locked 
    FROM dbr_entries e
    LEFT JOIN dbr_months_status s ON e.partner = s.partner AND e.month = s.month AND e.year = s.year
    ORDER BY e.year DESC, e.month DESC, e.partner ASC
  `).all();
  res.json(months);
});

router.post('/months/lock', (req, res) => {
  const { partner, month, year, is_locked } = req.body;
  const p = partner;
  if (!p) return res.status(400).json({ error: 'Partner is required' });
  const lockedVal = is_locked ? 1 : 0;
  
  const updateStmt = db.prepare('UPDATE dbr_months_status SET is_locked = ? WHERE partner = ? AND month = ? AND year = ?');
  const info = updateStmt.run(lockedVal, p, month, year);
  
  if (info.changes === 0) {
    const insertStmt = db.prepare('INSERT INTO dbr_months_status (partner, month, year, is_locked) VALUES (?, ?, ?, ?)');
    insertStmt.run(p, month, year, lockedVal);
  }
  
  res.json({ success: true });
});

router.get('/:partner/:month/:year', (req, res) => {
  const entries = db.prepare('SELECT * FROM dbr_entries WHERE partner = ? AND month = ? AND year = ?').all(req.params.partner, req.params.month, req.params.year);
  res.json(entries);
});

router.post('/:partner/:month/:year', (req, res) => {
  const { partner, month, year } = req.params;
  
  const status = db.prepare('SELECT is_locked FROM dbr_months_status WHERE partner = ? AND month = ? AND year = ?').get(partner, month, year) as any;
  if (status && status.is_locked) {
    return res.status(403).json({ error: 'This month is finalized and locked.' });
  }

  const entries = req.body;
  
  const uniqueDbrCustomersMap = new Map<string, string>();
  for (const e of entries) {
    if (e.customer_name && !uniqueDbrCustomersMap.has(e.customer_name)) {
      uniqueDbrCustomersMap.set(e.customer_name, e.legal_name || '');
    }
  }
  
  const existingCustomers = db.prepare('SELECT * FROM customers').all() as any[];
  
  const normalize = (s?: any) => {
    if (!s) return '';
    return String(s).toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');
  };

  const newCustomersAdded: string[] = [];
  const insertCustomerStmt = db.prepare('INSERT INTO customers (legal_name, partners) VALUES (?, ?)');
  const updateCustomerPartnersStmt = db.prepare('UPDATE customers SET partners = ? WHERE id = ?');
  
  const customerMatchMap = new Map<string, any>();
  
  for (const [customerName, dbrLegalName] of uniqueDbrCustomersMap.entries()) {
    let foundCustomer: any = null;
    
    for (const c of existingCustomers) {
      const dbName = String(c.legal_name || '').trim().toLowerCase();
      const dbCfn = String(c.cfn || '').trim().toLowerCase();
      const searchName = String(customerName || '').trim().toLowerCase();
      const searchLegalName = String(dbrLegalName || '').trim().toLowerCase();
      
      if (dbName === searchName || dbCfn === searchName) { foundCustomer = c; break; }
      if (searchLegalName && (dbName === searchLegalName || dbCfn === searchLegalName)) { foundCustomer = c; break; }

      const normDbName = normalize(dbName);
      const normSearchName = normalize(searchName);
      const normSearchLegalName = normalize(searchLegalName);

      if (normDbName && normSearchName && normDbName === normSearchName) { foundCustomer = c; break; }
      if (normDbName && normSearchLegalName && normDbName === normSearchLegalName) { foundCustomer = c; break; }

      if (normDbName.length > 10 && normSearchName.length > 10) {
        if (normDbName.includes(normSearchName) || normSearchName.includes(normDbName)) { foundCustomer = c; break; }
      }
      if (normDbName.length > 10 && normSearchLegalName.length > 10) {
        if (normDbName.includes(normSearchLegalName) || normSearchLegalName.includes(normDbName)) { foundCustomer = c; break; }
      }
    }
    
    if (!foundCustomer) {
      const result = insertCustomerStmt.run(customerName, partner);
      const newCust = { id: result.lastInsertRowid, legal_name: customerName, cfn: '', partners: partner };
      newCustomersAdded.push(customerName);
      existingCustomers.push(newCust as any);
      customerMatchMap.set(customerName, newCust);
    } else {
      customerMatchMap.set(customerName, foundCustomer);
      const currentPartners = String(foundCustomer.partners || '').split(',').map(p => p.trim()).filter(Boolean);
      if (!currentPartners.includes(partner)) {
        currentPartners.push(partner);
        const updatedPartners = currentPartners.join(', ');
        updateCustomerPartnersStmt.run(updatedPartners, foundCustomer.id);
        foundCustomer.partners = updatedPartners;
      }
    }
  }
  
  db.prepare('DELETE FROM dbr_entries WHERE partner = ? AND month = ? AND year = ?').run(partner, month, year);
  
  const stmt = db.prepare(`
    INSERT INTO dbr_entries (
      partner, month, year, fg_sow_po, invoice_number, customer_name, description, 
      part_sku, qty, unit_price, total, notes, approval_date, mat, car, 
      legal_name, service_level, line_item_description, wbs_code,
      period_month, csv_year, qty_2, telus_unit_price, telus_total
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  
  const partnerInfo = db.prepare('SELECT * FROM partners WHERE name = ?').get(partner) as any;
  const partnerServices = db.prepare('SELECT * FROM partner_services WHERE partner_id = ?').all(partnerInfo?.id) as any[];

  const insertMany = db.transaction((items) => {
    for (const item of items) {
      let costType: 'MRC' | 'OTC' | null = null;
      const service = partnerServices.find(s => s.sku === item.part_sku || s.line_item_description === item.description);
      if (service) {
        costType = service.cost_type;
      }

      if (!item.mat && partnerInfo) {
        if (costType === 'OTC') item.mat = partnerInfo.mat_code_otc;
        else if (costType === 'MRC') item.mat = partnerInfo.mat_code_mrc;
      }

      if (!item.wbs_code) {
        const customer = customerMatchMap.get(item.customer_name);
        if (customer) {
          if (costType === 'OTC') item.wbs_code = customer.wbs_otc;
          else item.wbs_code = customer.wbs;
        }
      }

      validateDbrEntry({ ...item, partner, month, year });
      stmt.run(
        partner, month, year, item.fg_sow_po, item.invoice_number, item.customer_name, item.description,
        item.part_sku, item.qty, item.unit_price, item.total, item.notes, item.approval_date,
        item.mat, item.car, item.legal_name, item.service_level, item.line_item_description, item.wbs_code,
        item.period_month, item.csv_year, item.qty_2, item.telus_unit_price, item.telus_total
      );
    }
  });
  
  insertMany(entries);
  res.json({ success: true, newCustomers: newCustomersAdded });
});

router.put('/:id', (req, res) => {
  const item = req.body;
  try {
    const entry = db.prepare('SELECT * FROM dbr_entries WHERE id = ?').get(req.params.id) as any;
    if (!entry) return res.status(404).json({ error: 'Entry not found' });
    
    const partnerInfo = db.prepare('SELECT * FROM partners WHERE name = ?').get(entry.partner) as any;
    const customer = db.prepare('SELECT * FROM customers WHERE legal_name = ? OR cfn = ?').get(item.customer_name, item.customer_name) as any;
    
    applyMappingRules(item, partnerInfo, customer);
    
    validateDbrEntry(item);
    const stmt = db.prepare(`
      UPDATE dbr_entries SET
        fg_sow_po = ?, invoice_number = ?, customer_name = ?, description = ?, 
        part_sku = ?, qty = ?, unit_price = ?, total = ?, notes = ?, approval_date = ?, 
        mat = ?, car = ?, legal_name = ?, service_level = ?, line_item_description = ?, wbs_code = ?,
        period_month = ?, csv_year = ?, qty_2 = ?, telus_unit_price = ?, telus_total = ?
      WHERE id = ?
    `);
    stmt.run(
      item.fg_sow_po, item.invoice_number, item.customer_name, item.description,
      item.part_sku, item.qty, item.unit_price, item.total, item.notes, item.approval_date,
      item.mat, item.car, item.legal_name, item.service_level, item.line_item_description, item.wbs_code,
      item.period_month, item.csv_year, item.qty_2, item.telus_unit_price, item.telus_total,
      req.params.id
    );
    res.json({ success: true });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

router.delete('/:partner/:month/:year', (req, res) => {
  const { partner, month, year } = req.params;
  const status = db.prepare('SELECT is_locked FROM dbr_months_status WHERE partner = ? AND month = ? AND year = ?').get(partner, month, year) as any;
  if (status && status.is_locked) {
    return res.status(403).json({ error: 'This month is finalized and locked.' });
  }

  db.prepare('DELETE FROM dbr_entries WHERE partner = ? AND month = ? AND year = ?').run(partner, month, year);
  db.prepare('DELETE FROM dbr_months_status WHERE partner = ? AND month = ? AND year = ?').run(partner, month, year);
  res.json({ success: true });
});

export default router;
