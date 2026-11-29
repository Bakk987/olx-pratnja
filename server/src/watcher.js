// Periodična provjera: nove oglase za spremljene pretrage i promjene cijena praćenih oglasa.
import { db, FieldValue } from './firebase.js';
import { search, getListing } from './olx.js';
import { fullMatch, describeSearch } from './matcher.js';
import { notify } from './notify.js';

const SEEN_LIMIT = 1500;
const HISTORY_LIMIT = 300;
const MAX_NOTIFS_PER_SEARCH = 10;

const fmt = (n) => `${Number(n).toLocaleString('bs-BA')} KM`;

// ---------- pretrage ----------

async function fetchCandidates(s, pages) {
  const all = [];
  for (let page = 1; page <= pages; page++) {
    const { items, lastPage } = await search({
      q: s.q,
      categoryId: s.categoryId,
      priceFrom: s.priceFrom,
      priceTo: s.priceTo,
      page,
    });
    all.push(...items);
    if (page >= lastPage || !items.length) break;
  }
  return all;
}

export async function checkSearch(uid, ref, s) {
  const seen = new Set(s.seenIds || []);

  // Prva provjera: samo zapamti postojeće oglase (da ne pošaljemo 100 obavijesti odjednom).
  if (!s.initialized) {
    const items = await fetchCandidates(s, 3);
    await ref.update({
      seenIds: [...new Set(items.map((i) => i.id))].slice(0, SEEN_LIMIT),
      initialized: true,
      lastCheckedAt: FieldValue.serverTimestamp(),
      lastError: FieldValue.delete(),
    });
    return { newMatches: 0 };
  }

  let items = await fetchCandidates(s, 1);
  // Ako je na prvoj stranici sve novo, pogledaj i drugu.
  if (items.length >= 40 && items.every((i) => !seen.has(i.id))) items = await fetchCandidates(s, 2);

  const fresh = items.filter((i) => !seen.has(i.id));
  const matches = [];
  const processed = [];
  for (const item of fresh) {
    try {
      const { match } = await fullMatch(s, item);
      processed.push(item.id);
      if (match) matches.push(item);
    } catch (err) {
      // nije uspjelo dohvatiti detalje — pokušaj ponovo sljedeći put
      console.warn(`[search] detalji ${item.id}:`, err.message);
    }
  }

  for (const item of matches.slice(0, MAX_NOTIFS_PER_SEARCH)) {
    await notify(uid, {
      type: 'new_listing',
      title: `Novi oglas: ${item.title}`,
      body: `${item.displayPrice}${item.labels.length ? ' · ' + item.labels.join(' · ') : ''}\nPretraga: ${s.name || describeSearch(s)}`,
      url: item.url,
      image: item.image || undefined,
      price: item.price,
      searchId: ref.id,
      listingId: item.id,
    });
  }
  if (matches.length > MAX_NOTIFS_PER_SEARCH) {
    await notify(uid, {
      type: 'new_listing',
      title: `+${matches.length - MAX_NOTIFS_PER_SEARCH} novih oglasa`,
      body: `Za pretragu "${s.name || describeSearch(s)}" ima još novih oglasa.`,
      searchId: ref.id,
    });
  }

  const update = {
    lastCheckedAt: FieldValue.serverTimestamp(),
    lastError: FieldValue.delete(),
  };
  if (processed.length) update.seenIds = [...new Set([...processed, ...(s.seenIds || [])])].slice(0, SEEN_LIMIT);
  if (matches.length) {
    update.matchCount = FieldValue.increment(matches.length);
    update.lastMatchAt = FieldValue.serverTimestamp();
    update.recentMatches = [
      ...matches.map((m) => ({ id: m.id, title: m.title, price: m.price, displayPrice: m.displayPrice, image: m.image, url: m.url, foundAt: Date.now() })),
      ...(s.recentMatches || []),
    ].slice(0, 30);
  }
  await ref.update(update);
  return { newMatches: matches.length };
}

// ---------- praćeni oglasi (cijena) ----------

export async function checkTracked(uid, ref, t) {
  const listing = await getListing(t.listingId, { fresh: true });

  if (!listing || listing.status !== 'active' || !listing.visible) {
    await ref.update({
      active: false,
      status: listing ? listing.status || 'inactive' : 'removed',
      lastCheckedAt: FieldValue.serverTimestamp(),
    });
    await notify(uid, {
      type: 'listing_removed',
      title: `Oglas više nije aktivan`,
      body: `"${t.title}" je uklonjen, prodan ili istekao. Praćenje je zaustavljeno.`,
      url: t.url,
      image: t.image || undefined,
      listingId: t.listingId,
    });
    return;
  }

  const update = {
    title: listing.title,
    image: listing.image || t.image || null,
    displayPrice: listing.displayPrice,
    status: 'active',
    lastCheckedAt: FieldValue.serverTimestamp(),
  };

  const old = Number(t.currentPrice);
  const now = listing.price;
  if (now !== old) {
    update.currentPrice = now;
    update.priceHistory = [...(t.priceHistory || []), { price: now, at: Date.now() }].slice(-HISTORY_LIMIT);
    const prices = [now, old, t.lowestPrice].filter((p) => Number(p) > 0);
    update.lowestPrice = prices.length ? Math.min(...prices) : 0;

    const down = now < old;
    const diff = Math.abs(now - old);
    const pct = old ? Math.round((diff / old) * 100) : 0;
    const wantDown = t.notifyOn !== 'any';

    if (!wantDown || down) {
      await notify(uid, {
        type: 'price_change',
        title: `${down ? '📉 Cijena snižena' : '📈 Cijena povećana'}: ${listing.title}`,
        body: `${old ? fmt(old) : 'Po dogovoru'} → ${listing.displayPrice}${old && now ? ` (${down ? '-' : '+'}${fmt(diff)}, ${pct}%)` : ''}`,
        url: listing.url,
        image: listing.image || undefined,
        price: now,
        listingId: listing.id,
      });
    }

    const target = Number(t.targetPrice);
    if (target && now && now <= target && !(old && old <= target)) {
      await notify(uid, {
        type: 'target_reached',
        title: `🎯 Ciljna cijena dostignuta: ${listing.title}`,
        body: `Sada ${listing.displayPrice} (tvoj cilj: ${fmt(target)})`,
        url: listing.url,
        image: listing.image || undefined,
        price: now,
        listingId: listing.id,
      });
    }
  }
  await ref.update(update);
}

// ---------- glavni ciklus ----------

let running = false;

async function checkUser(uid) {
  const userRef = db.collection('users').doc(uid);
  const stats = { searches: 0, tracked: 0, newMatches: 0, errors: 0 };

  const searches = await userRef.collection('searches').where('active', '==', true).get();
  for (const d of searches.docs) {
    try {
      const r = await checkSearch(uid, d.ref, d.data());
      stats.searches++;
      stats.newMatches += r.newMatches;
    } catch (err) {
      stats.errors++;
      console.error(`[search] ${uid}/${d.id}:`, err.message);
      await d.ref.update({ lastError: err.message, lastCheckedAt: FieldValue.serverTimestamp() }).catch(() => {});
    }
  }

  const tracked = await userRef.collection('tracked').where('active', '==', true).get();
  for (const d of tracked.docs) {
    try {
      await checkTracked(uid, d.ref, d.data());
      stats.tracked++;
    } catch (err) {
      stats.errors++;
      console.error(`[tracked] ${uid}/${d.id}:`, err.message);
    }
  }
  return stats;
}

export async function runCycle() {
  if (running) return null;
  running = true;
  const started = Date.now();
  const total = { users: 0, searches: 0, tracked: 0, newMatches: 0, errors: 0 };
  try {
    const users = await db.collection('users').listDocuments();
    for (const u of users) {
      const s = await checkUser(u.id);
      total.users++;
      for (const k of ['searches', 'tracked', 'newMatches', 'errors']) total[k] += s[k];
    }
    console.log(
      `[ciklus] ${new Date().toLocaleTimeString('bs-BA')} korisnika=${total.users} pretraga=${total.searches} ` +
        `praćenih=${total.tracked} novih=${total.newMatches} grešaka=${total.errors} (${((Date.now() - started) / 1000).toFixed(1)}s)`
    );
    return total;
  } finally {
    running = false;
  }
}

/** Ručna provjera za jednog korisnika (dugme "Provjeri sada"). */
export async function runForUser(uid) {
  return checkUser(uid);
}
