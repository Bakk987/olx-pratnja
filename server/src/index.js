import express from 'express';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { auth } from './firebase.js';
import * as olx from './olx.js';
import { fullMatch } from './matcher.js';
import { runCycle, runForUser } from './watcher.js';
import { emailEnabled } from './notify.js';

const PORT = Number(process.env.PORT || 3001);
const INTERVAL_MIN = Number(process.env.CHECK_INTERVAL_MINUTES || 5);

const app = express();
app.use(express.json());

// --- svi /api pozivi zahtijevaju prijavljenog Firebase korisnika ---
async function requireUser(req, res, next) {
  const m = (req.headers.authorization || '').match(/^Bearer (.+)$/);
  if (!m) return res.status(401).json({ error: 'Niste prijavljeni.' });
  try {
    req.user = await auth.verifyIdToken(m[1]);
    next();
  } catch {
    res.status(401).json({ error: 'Sesija je istekla, prijavite se ponovo.' });
  }
}

const wrap = (fn) => (req, res) =>
  fn(req, res).catch((err) => {
    console.error(err);
    res.status(502).json({ error: err.message || 'Greška pri komunikaciji s OLX.ba' });
  });

app.get('/api/health', (req, res) => res.json({ ok: true, emailEnabled: emailEnabled(), intervalMinutes: INTERVAL_MIN }));

app.use('/api', requireUser);

app.get('/api/categories', wrap(async (req, res) => {
  res.json(await olx.getCategories(req.query.parent ? Number(req.query.parent) : null));
}));

app.get('/api/categories/:id/attributes', wrap(async (req, res) => {
  res.json(await olx.getAttributes(Number(req.params.id)));
}));

// Pregled trenutnih rezultata za pretragu (prije/poslije spremanja)
app.post('/api/preview', wrap(async (req, res) => {
  const s = req.body || {};
  const { items, total } = await olx.search({
    q: s.q,
    categoryId: s.categoryId,
    priceFrom: s.priceFrom,
    priceTo: s.priceTo,
    page: 1,
    perPage: 40,
  });
  const results = [];
  for (const item of items) {
    try {
      if ((await fullMatch(s, item)).match) results.push(item);
    } catch {
      /* preskoči */
    }
  }
  res.json({ total, checked: items.length, results });
}));

app.get('/api/listing', wrap(async (req, res) => {
  const id = olx.parseListingId(req.query.input);
  if (!id) return res.status(400).json({ error: 'Neispravan link ili ID oglasa.' });
  const listing = await olx.getListing(id, { fresh: true });
  if (!listing) return res.status(404).json({ error: 'Oglas nije pronađen.' });
  res.json(listing);
}));

const lastManual = new Map();
app.post('/api/check-now', wrap(async (req, res) => {
  const last = lastManual.get(req.user.uid) || 0;
  if (Date.now() - last < 60_000) return res.status(429).json({ error: 'Sačekajte minutu prije nove ručne provjere.' });
  lastManual.set(req.user.uid, Date.now());
  res.json(await runForUser(req.user.uid));
}));

// --- produkcija: server servira i izgrađeni frontend (web/dist) ---
const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../web/dist');
if (existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^\/(?!api\/).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.listen(PORT, () => {
  console.log(`OLX Praćenje server: http://localhost:${PORT}  (provjera svakih ${INTERVAL_MIN} min)`);
});

// --- periodična provjera ---
const tick = () => runCycle().catch((err) => console.error('[ciklus] greška:', err));
setTimeout(tick, 5_000);
setInterval(tick, INTERVAL_MIN * 60_000);
