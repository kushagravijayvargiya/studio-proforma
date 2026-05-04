import express from 'express';
import { createServer as createViteServer } from 'vite';
import * as dotenv from 'dotenv';
import path from 'path';
import partnersRouter from './server/routes/partners';
import customersRouter from './server/routes/customers';
import dbrRouter from './server/routes/dbr';
import dashboardRouter from './server/routes/dashboard';
import chatRouter from './server/routes/chat';
import fuelixRouter from './server/routes/fuelix';

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '50mb' }));

// API Routes
app.use('/api/partners', partnersRouter);
app.use('/api/customers', customersRouter);
app.use('/api/dbr', dbrRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/chat', chatRouter);
app.use('/api/fuelix', fuelixRouter);

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
