import express from 'express';

const router = express.Router();

router.all('/*', async (req, res) => {
  try {
    const apiKey = process.env.FUEL_IX_API_KEY;
    // Base URL from env or default
    const baseUrl = process.env.FUEL_IX_API_URL?.replace(/\/v1\/chat\/completions$/, '') || 'https://api.fuelix.ai';
    
    // Construct the target URL
    const targetUrl = `${baseUrl}${req.originalUrl.replace('/api/fuelix', '')}`;
    
    const response = await fetch(targetUrl, {
      method: req.method,
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': req.headers['content-type'] || 'application/json',
      },
      body: req.method !== 'GET' ? (req.headers['content-type']?.includes('application/json') ? JSON.stringify(req.body) : req.body) : undefined,
    });

    const data = await response.json();
    res.status(response.status).json(data);
  } catch (error: any) {
    console.error('FueliX API Proxy Error:', error);
    res.status(500).json({ error: error.message });
  }
});

export default router;
