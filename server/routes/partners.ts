import express from 'express';
import db from '../db';
import { validatePartner } from '../utils/validation';

const router = express.Router();

router.get('/', (req, res) => {
  const partners = db.prepare('SELECT * FROM partners').all() as any[];
  const services = db.prepare('SELECT * FROM partner_services').all() as any[];
  
  const partnersWithServices = partners.map(p => ({
    ...p,
    services: services.filter(s => s.partner_id === p.id)
  }));
  res.json(partnersWithServices);
});

router.post('/', (req, res) => {
  const { name, mat_code_otc, mat_code_mrc, services } = req.body;
  try {
    validatePartner({ name });
    const stmt = db.prepare('INSERT INTO partners (name, mat_code_otc, mat_code_mrc) VALUES (?, ?, ?)');
    const info = stmt.run(name, mat_code_otc, mat_code_mrc);
    const partnerId = info.lastInsertRowid;
    
    if (services && services.length > 0) {
      const srvStmt = db.prepare('INSERT INTO partner_services (partner_id, line_item_description, sku, cost_type) VALUES (?, ?, ?, ?)');
      const insertServices = db.transaction((srvs) => {
        for (const s of srvs) {
          const desc = s.line_item_description || '';
          if (s.cost_type && !['MRC', 'OTC'].includes(s.cost_type)) throw new Error('Cost type must be MRC or OTC');
          srvStmt.run(partnerId, desc, s.sku, s.cost_type);
        }
      });
      insertServices(services);
    }
    res.json({ id: partnerId });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

router.put('/:id', (req, res) => {
  const { name, mat_code_otc, mat_code_mrc, services } = req.body;
  const partnerId = req.params.id;
  
  try {
    validatePartner({ name });
    db.prepare('UPDATE partners SET name = ?, mat_code_otc = ?, mat_code_mrc = ? WHERE id = ?')
      .run(name, mat_code_otc, mat_code_mrc, partnerId);
      
    db.prepare('DELETE FROM partner_services WHERE partner_id = ?').run(partnerId);
    if (services && services.length > 0) {
      const srvStmt = db.prepare('INSERT INTO partner_services (partner_id, line_item_description, sku, cost_type) VALUES (?, ?, ?, ?)');
      const insertServices = db.transaction((srvs) => {
        for (const s of srvs) {
          const desc = s.line_item_description || '';
          if (s.cost_type && !['MRC', 'OTC'].includes(s.cost_type)) throw new Error('Cost type must be MRC or OTC');
          srvStmt.run(partnerId, desc, s.sku, s.cost_type);
        }
      });
      insertServices(services);
    }
    res.json({ success: true });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

router.delete('/:id', (req, res) => {
  const partnerId = req.params.id;
  db.prepare('DELETE FROM partner_services WHERE partner_id = ?').run(partnerId);
  db.prepare('DELETE FROM partners WHERE id = ?').run(partnerId);
  res.json({ success: true });
});

export default router;
