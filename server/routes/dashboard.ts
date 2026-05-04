import express from 'express';
import db from '../db';

const router = express.Router();

router.get('/stats', (req, res) => {
  const partner = req.query.partner as string;
  
  let totalCustomers = 0;
  if (partner && partner !== 'All') {
    totalCustomers = db.prepare("SELECT COUNT(*) as count FROM customers WHERE partners LIKE ?").get(`%${partner}%`).count;
  } else {
    totalCustomers = db.prepare('SELECT COUNT(*) as count FROM customers').get().count;
  }

  let totalMonths = 0;
  let totalRevenue = 0;
  let totalEntries = 0;
  let recentUploads = [];

  if (partner && partner !== 'All') {
    totalMonths = db.prepare('SELECT COUNT(DISTINCT month || year) as count FROM dbr_entries WHERE partner = ?').get(partner).count;
    totalRevenue = db.prepare('SELECT SUM(telus_total) as total FROM dbr_entries WHERE partner = ?').get(partner).total || 0;
    totalEntries = db.prepare('SELECT COUNT(*) as count FROM dbr_entries WHERE partner = ?').get(partner).count;
    recentUploads = db.prepare('SELECT DISTINCT partner, month, year FROM dbr_entries WHERE partner = ? ORDER BY id DESC LIMIT 5').all(partner);
  } else {
    totalMonths = db.prepare('SELECT COUNT(DISTINCT month || year) as count FROM dbr_entries').get().count;
    totalRevenue = db.prepare('SELECT SUM(telus_total) as total FROM dbr_entries').get().total || 0;
    totalEntries = db.prepare('SELECT COUNT(*) as count FROM dbr_entries').get().count;
    recentUploads = db.prepare('SELECT DISTINCT partner, month, year FROM dbr_entries ORDER BY id DESC LIMIT 5').all();
  }
  
  res.json({
    totalCustomers,
    totalMonths,
    totalRevenue,
    totalEntries,
    recentUploads
  });
});

router.get('/analytics', (req, res) => {
  const partner = req.query.partner as string;
  const whereClause = partner && partner !== 'All' ? 'WHERE partner = ?' : '';
  const params = partner && partner !== 'All' ? [partner] : [];

  const revenueTrend = db.prepare(`
    SELECT month, year, SUM(telus_total) as total 
    FROM dbr_entries 
    ${whereClause}
    GROUP BY year, month 
    ORDER BY year ASC, month ASC
  `).all(...params);

  const revenueByPartner = db.prepare(`
    SELECT partner as name, SUM(telus_total) as value 
    FROM dbr_entries 
    GROUP BY partner
  `).all();

  const topCustomers = db.prepare(`
    SELECT customer_name as name, SUM(telus_total) as value 
    FROM dbr_entries 
    ${whereClause}
    GROUP BY customer_name 
    ORDER BY value DESC 
    LIMIT 5
  `).all(...params);

  const serviceDistribution = db.prepare(`
    SELECT 
      CASE 
        WHEN service_cost_type IS NOT NULL THEN service_cost_type
        WHEN UPPER(TRIM(mat)) = 'OTC' THEN 'OTC'
        WHEN mat IN (SELECT mat_code_otc FROM partners) THEN 'OTC'
        ELSE 'MRC'
      END as name,
      SUM(telus_total) as value
    FROM (
      SELECT 
        e.mat,
        e.telus_total,
        (SELECT ps.cost_type FROM partner_services ps 
         JOIN partners p ON ps.partner_id = p.id 
         WHERE p.name = e.partner 
         AND (
           (e.part_sku IS NOT NULL AND e.part_sku != '' AND ps.sku = e.part_sku) OR 
           (e.line_item_description IS NOT NULL AND e.line_item_description != '' AND ps.line_item_description = e.line_item_description)
         )
         LIMIT 1) as service_cost_type
      FROM dbr_entries e
      ${whereClause}
    )
    GROUP BY name
  `).all(...params);

  res.json({
    revenueTrend,
    revenueByPartner,
    topCustomers,
    serviceDistribution
  });
});

export default router;
