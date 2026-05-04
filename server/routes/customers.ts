import express from 'express';
import db from '../db';
import { validateCustomer } from '../utils/validation';

const router = express.Router();

router.get('/', (req, res) => {
  const customers = db.prepare('SELECT * FROM customers').all();
  res.json(customers);
});

router.post('/', (req, res) => {
  const { cfn, legal_name, address, postal_code, country, email, hardcopy, partners, wbs, wbs_otc } = req.body;
  try {
    validateCustomer({ cfn, legal_name, email });
    const stmt = db.prepare('INSERT INTO customers (cfn, legal_name, address, postal_code, country, email, hardcopy, partners, wbs, wbs_otc) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    const info = stmt.run(cfn, legal_name, address, postal_code, country, email, hardcopy, partners, wbs, wbs_otc);
    res.json({ id: info.lastInsertRowid });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

router.put('/:id', (req, res) => {
  const { cfn, legal_name, address, postal_code, country, email, hardcopy, partners, wbs, wbs_otc } = req.body;
  try {
    validateCustomer({ cfn, legal_name, email });
    const stmt = db.prepare('UPDATE customers SET cfn = ?, legal_name = ?, address = ?, postal_code = ?, country = ?, email = ?, hardcopy = ?, partners = ?, wbs = ?, wbs_otc = ? WHERE id = ?');
    stmt.run(cfn, legal_name, address, postal_code, country, email, hardcopy, partners, wbs, wbs_otc, req.params.id);
    res.json({ success: true });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

router.delete('/:id', (req, res) => {
  const stmt = db.prepare('DELETE FROM customers WHERE id = ?');
  stmt.run(req.params.id);
  res.json({ success: true });
});

router.post('/bulk', (req, res) => {
  const customers = req.body;
  try {
    const insertMany = db.transaction((cats) => {
      db.prepare('DELETE FROM customers').run();
      const stmt = db.prepare('INSERT INTO customers (cfn, legal_name, address, postal_code, country, email, hardcopy, partners, wbs, wbs_otc) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
      for (const cat of cats) {
        validateCustomer(cat);
        stmt.run(cat.cfn, cat.legal_name, cat.address, cat.postal_code, cat.country, cat.email, cat.hardcopy, cat.partners, cat.wbs, cat.wbs_otc);
      }
    });
    insertMany(customers);
    res.json({ success: true });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

export default router;
