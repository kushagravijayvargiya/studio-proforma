import express from 'express';
import db from '../db';

const router = express.Router();

router.post('/', async (req, res) => {
  try {
    const { messages, context } = req.body;
    let apiKey = process.env.FUEL_IX_API_KEY;
    
    // 1. Fetch ALL Partners and their Services
    const partners = db.prepare('SELECT * FROM partners').all() as any[];
    const services = db.prepare('SELECT * FROM partner_services').all() as any[];
    const partnersContext = partners.map(p => {
      const pServices = services.filter(s => s.partner_id === p.id);
      return `Partner: ${p.name} (OTC Code: ${p.mat_code_otc}, MRC Code: ${p.mat_code_mrc})\nServices: ${pServices.map(s => `${s.line_item_description || s.service_name || 'Unnamed'} [${s.sku}] (${s.cost_type})`).join(', ')}`;
    }).join('\n\n');

    // 2. Fetch ALL Customers and their linked Partners
    const customers = db.prepare('SELECT legal_name, cfn, partners, wbs, wbs_otc FROM customers').all() as any[];
    const customersContext = `Total Customers (${customers.length}):\n${customers.map(c => `- ${c.legal_name} (${c.cfn || 'No CFN'}) | Partners: ${c.partners || 'None'}`).join('\n')}`;

    // 3. Fetch Global Stats
    const totalEntries = db.prepare('SELECT COUNT(*) as count FROM dbr_entries').get() as { count: number };
    const totalRevenueRow = db.prepare('SELECT SUM(telus_total) as total FROM dbr_entries').get() as { total: number | null };
    const totalRevenue = totalRevenueRow.total || 0;
    
    // 4. Revenue Aggregations
    const revenueByPartner = db.prepare('SELECT partner, SUM(telus_total) as total FROM dbr_entries GROUP BY partner').all() as any[];
    const partnerRevenueContext = revenueByPartner.map(p => `${p.partner}: $${(p.total || 0).toFixed(2)}`).join(', ');

    const revenueByMonth = db.prepare('SELECT month, year, SUM(telus_total) as total FROM dbr_entries GROUP BY year, month ORDER BY year DESC, month DESC LIMIT 12').all() as any[];
    const monthContext = revenueByMonth.map(m => `${m.month}/${m.year}: $${(m.total || 0).toFixed(2)}`).join(', ');

    // 5. Recent DBR entries (limited for token efficiency but enough for context)
    const recentEntries = db.prepare('SELECT partner, month, year, customer_name, description, part_sku, qty, telus_unit_price, telus_total, mat FROM dbr_entries ORDER BY id DESC LIMIT 50').all();
    
    const globalContext = `DATABASE ACCESS (FUELIX CONTEXT):
--- PARTNERS & SERVICES ---
${partnersContext}

--- CUSTOMER DATABASE ---
${customersContext}

--- BILLING SUMMARY ---
- Total Billing Entries: ${totalEntries.count}
- Total Revenue: $${totalRevenue.toFixed(2)}
- Revenue by Partner: ${partnerRevenueContext}
- Revenue by Month (Last 12): ${monthContext}

--- RECENT BILLING ENTRIES (Last 50) ---
${JSON.stringify(recentEntries, null, 2)}`;

    // If the user doesn't have a valid API key...
    const isInvalidKey = !apiKey || 
                         apiKey === 'MY_FUEL_IX_API_KEY' || 
                         apiKey === 'your_api_key_here' ||
                         apiKey.length < 10;

    if (isInvalidKey) {
      console.log('Using mocked chat response due to missing/invalid Fuel iX API key.');
      await new Promise(resolve => setTimeout(resolve, 1000));
      const lastMessage = messages[messages.length - 1]?.content || '';
      let mockReply = `I am Fuelix, currently in offline mode. I have access to the full database: ${customers.length} customers, ${partners.length} partners, and $${totalRevenue.toFixed(2)} total revenue. `;
      
      if (lastMessage.toLowerCase().includes('hello') || lastMessage.toLowerCase().includes('hi')) {
        mockReply += "Hello! I have full visibility into your customer database and partner configurations. How can I assist you?";
      } else {
        mockReply += `You asked: "${lastMessage}". I can see all your data, but I need a valid FUEL_IX_API_KEY to provide advanced reasoning.`;
      }
      return res.json({ message: mockReply });
    }

    // Build the system prompt with FULL database context
    let systemInstruction = "You are Fuelix, an expert AI assistant for the TELUS Billing Manager application. You have FULL ACCESS to the application's database including customers, partners, services, and billing reports.";
    systemInstruction += "\n\nUse the provided DATABASE ACCESS context to answer questions accurately. If the information isn't in the context, state that you don't have that specific record.";
    systemInstruction += `\n\n${globalContext}`;
    
    if (context) {
      systemInstruction += `\n\nUser is currently viewing this specific data:\n${JSON.stringify(context, null, 2)}`;
    }
    
    const formattedMessages = [
      { role: 'system', content: systemInstruction },
      ...messages.map((msg: any) => ({
        role: msg.role === 'assistant' ? 'assistant' : 'user',
        content: msg.content
      }))
    ];

    const envUrl = process.env.FUEL_IX_API_URL;
    const apiUrl = envUrl && envUrl.startsWith('http') ? envUrl : 'https://api.fuelix.ai/v1/chat/completions';
    const modelName = process.env.FUEL_IX_MODEL || 'claude-sonnet-4-6';
    
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: modelName,
        messages: formattedMessages
      })
    });

    if (!response.ok) {
        const errText = await response.text();
        throw new Error(`Fuel iX API Error: ${response.status} ${errText}`);
    }

    const data = await response.json();
    res.json({ message: data.choices[0].message.content });
  } catch (error: any) {
    console.error('Chat API Error:', error);
    res.status(500).json({ error: error.message || 'Failed to communicate with Fuelix.' });
  }
});

export default router;
