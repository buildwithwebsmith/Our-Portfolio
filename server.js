import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import dotenv from 'dotenv';
import express from 'express';
import contact, { getMailConfig } from './api/contact.js';

dotenv.config({ path: ['.env.local', '.env'] });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();

const PORT = Number(process.env.PORT || 8787);
app.use(express.json({ limit: '40kb' }));
app.all('/api/contact', contact);

app.get('/api/health', (_req, res) => {
  const config = getMailConfig();
  res.json({
    ok: true,
    emailConfigured: Boolean(config.pass),
    fallbackMode: process.env.CONTACT_FALLBACK_MODE || null,
    recipient: config.recipient,
    smtpHost: config.host,
    smtpUser: config.user,
    whatsappPhone: process.env.WHATSAPP_PHONE || '917066966763',
  });
});

const distDir = path.join(__dirname, 'dist');

if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) {
      return next();
    }

    return res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`Websmith server listening on http://localhost:${PORT}`);
});
