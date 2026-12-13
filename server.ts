import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  lookupDebtFromGas,
  pingGasWebApp,
  readGasConfig,
  submitPaymentToGas,
  writeGasConfig,
} from './src/server/gasClient';
import { lookupPublicDebt, submitPublicPayment } from './src/server/store';

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Google Apps Script connection config (stored server-side so customers don't configure anything)
  app.get('/api/gas-config', (_req, res) => {
    try {
      const cfg = readGasConfig();
      res.json({
        connected: Boolean(cfg.gasWebAppUrl),
        gasWebAppUrl: cfg.gasWebAppUrl,
        updatedAt: cfg.updatedAt || null,
      });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/gas-config/test', async (req, res) => {
    try {
      const url = String(req.body?.gasWebAppUrl || '').trim();
      const result = await pingGasWebApp(url);
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.put('/api/gas-config', async (req, res) => {
    try {
      const rawUrl = String(req.body?.gasWebAppUrl || '').trim();
      const { config, warning } = writeGasConfig(rawUrl);

      let pingResult: { storeName?: string; bankId?: string } | null = null;
      if (config.gasWebAppUrl) {
        pingResult = await pingGasWebApp(config.gasWebAppUrl);
      }

      res.json({
        connected: Boolean(config.gasWebAppUrl),
        gasWebAppUrl: config.gasWebAppUrl,
        updatedAt: config.updatedAt || null,
        warning,
        storeName: pingResult?.storeName,
        bankId: pingResult?.bankId,
      });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // Serve Google Apps Script source files (Code.gs + Index.html) for shop owner setup
  app.get('/api/gas-files', (_req, res) => {
    try {
      const gasDir = path.resolve(process.cwd(), 'google-apps-script');
      const codeGsPath = path.join(gasDir, 'Code.gs');
      const indexHtmlPath = path.join(gasDir, 'Index.html');
      const codeGs = fs.existsSync(codeGsPath)
        ? fs.readFileSync(codeGsPath, 'utf8')
        : '';
      const indexHtml = fs.existsSync(indexHtmlPath)
        ? fs.readFileSync(indexHtmlPath, 'utf8')
        : '';
      res.json({ codeGs, indexHtml });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // Customer Debt Lookup API (forwards to Google Apps Script when connected, demo fallback otherwise)
  app.get('/api/public/lookup', async (req, res) => {
    try {
      const q = String(req.query.q || '');
      const type = req.query.type ? String(req.query.type) : undefined;
      const cfg = readGasConfig();

      if (cfg.gasWebAppUrl) {
        const gasRes = await lookupDebtFromGas(cfg.gasWebAppUrl, q, type);
        res.json({ ...gasRes, source: 'gas' });
        return;
      }

      const demoRes = lookupPublicDebt(q, type);
      res.json({ ...demoRes, source: 'demo' });
    } catch (err) {
      res.status(502).json({ error: (err as Error).message });
    }
  });

  // Customer Payment Submission API (writes to ChoDuyet or GiaoDich in Google Sheets when connected)
  app.post('/api/public/pay', async (req, res) => {
    try {
      const { targetType, targetId, amount, method, transferContent, payerNote } =
        req.body || {};

      const cleanPayload = {
        targetType: (targetType === 'family' ? 'family' : 'customer') as
          | 'customer'
          | 'family',
        targetId: String(targetId || ''),
        amount: Number(amount),
        method: method || 'bank_transfer',
        transferContent: String(transferContent || ''),
        payerNote: payerNote ? String(payerNote) : undefined,
      };

      const cfg = readGasConfig();
      if (cfg.gasWebAppUrl) {
        const gasRes = await submitPaymentToGas(cfg.gasWebAppUrl, cleanPayload);
        const lookupResult =
          gasRes.lookupResult && typeof gasRes.lookupResult === 'object'
            ? { ...(gasRes.lookupResult as Record<string, unknown>), source: 'gas' }
            : gasRes.lookupResult;
        res.status(201).json({ ...gasRes, lookupResult, source: 'gas' });
        return;
      }

      const demoRes = submitPublicPayment(cleanPayload);
      res.status(201).json({
        ...demoRes,
        lookupResult: { ...demoRes.lookupResult, source: 'demo' },
        source: 'demo',
      });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  const isProd =
    process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve('dist'));
  if (isProd) {
    const distDir = path.resolve('dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer();
