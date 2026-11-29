// Klijent za javni OLX.ba API (api.olx.ba).
// Browser ne može direktno pozivati API (nema CORS), pa sve ide preko ovog servera.

const BASE = 'https://api.olx.ba';
const UA = 'Mozilla/5.0 (compatible; OLXPracenje/1.0)';
const MIN_GAP_MS = Number(process.env.OLX_MIN_REQUEST_GAP_MS || 350);

let lastRequestAt = 0;
let queue = Promise.resolve();

// Svi zahtjevi idu jedan po jedan, s malim razmakom, da ne opterećujemo OLX.
function throttle() {
  const p = queue.then(async () => {
    const wait = lastRequestAt + MIN_GAP_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastRequestAt = Date.now();
  });
  queue = p.catch(() => {});
  return p;
}

class NotFoundError extends Error {}

async function get(path, params = {}, { retries = 2 } = {}) {
  const url = new URL(BASE + path);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
  }
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    await throttle();
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, Accept: 'application/json' },
        signal: AbortSignal.timeout(15000),
      });
      if (res.status === 404) throw new NotFoundError(path);
      if (!res.ok) throw new Error(`OLX ${res.status} za ${url.pathname}`);
      return await res.json();
    } catch (err) {
      if (err instanceof NotFoundError) throw err;
      lastErr = err;
      await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
    }
  }
  throw lastErr;
}

// --- mali keš (kategorije/atributi se rijetko mijenjaju, detalji oglasa kratko) ---
const cache = new Map();
async function cached(key, ttlMs, fn) {
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return hit.value;
  const value = await fn();
  cache.set(key, { value, expires: Date.now() + ttlMs });
  if (cache.size > 5000) {
    for (const [k, v] of cache) if (v.expires <= Date.now()) cache.delete(k);
  }
  return value;
}

export function listingUrl(id) {
  return `https://olx.ba/artikal/${id}`;
}

export function parseListingId(input) {
  const s = String(input || '').trim();
  if (/^\d+$/.test(s)) return s;
  const m = s.match(/artikal\/(?:[^/?#]*-)?(\d+)(?:[/?#]|$)/) || s.match(/(\d{5,})(?!.*\d{5,})/);
  return m ? m[1] : null;
}

function normalizeSearchItem(x) {
  return {
    id: String(x.id),
    title: x.title,
    price: Number(x.price) || 0,
    displayPrice: x.display_price || (x.price ? `${x.price} KM` : 'Po dogovoru'),
    image: x.image || (x.images && x.images[0]) || null,
    date: x.date ? x.date * 1000 : null,
    cityId: x.city_id ?? null,
    categoryId: x.category_id ?? null,
    labels: (x.special_labels || []).map((l) => `${l.value}${l.unit ? ' ' + l.unit : ''}`),
    sponsored: Boolean(x.sponsored),
    url: listingUrl(x.id),
  };
}

export async function search({ q, categoryId, priceFrom, priceTo, page = 1, perPage = 40 }) {
  const data = await get('/search', {
    q,
    category_id: categoryId,
    price_from: priceFrom,
    price_to: priceTo,
    sort_by: 'date',
    sort_order: 'desc',
    page,
    per_page: perPage,
  });
  return {
    items: (data.data || []).map(normalizeSearchItem),
    total: data.meta?.total ?? 0,
    lastPage: data.meta?.last_page ?? 1,
  };
}

export async function getListing(id, { fresh = false } = {}) {
  const load = async () => {
    try {
      const raw = await get(`/listings/${id}`);
      const d = raw?.data?.id ? raw.data : raw;
      const images = (d.images || []).map((i) => (typeof i === 'string' ? i : i.url || i.src)).filter(Boolean);
      return {
        id: String(d.id),
        title: d.title,
        price: Number(d.price) || 0,
        displayPrice: d.display_price || (d.price ? `${d.price} KM` : 'Po dogovoru'),
        status: d.status,
        visible: d.visible !== false,
        image: images[0] || null,
        categoryId: d.category_id,
        cityId: d.cities?.[0]?.id ?? null,
        attributes: (d.attributes || []).map((a) => ({ id: a.id, name: a.name, value: a.value, code: a.attr_code })),
        url: listingUrl(d.id),
      };
    } catch (err) {
      if (err instanceof NotFoundError) return null;
      throw err;
    }
  };
  return fresh ? load() : cached(`listing:${id}`, 10 * 60 * 1000, load);
}

export async function getCategories(parentId) {
  return cached(`cats:${parentId || 'root'}`, 24 * 3600 * 1000, async () => {
    try {
      const { data } = await get(parentId ? `/categories/${parentId}` : '/categories');
      const list = Array.isArray(data) ? data : data?.sub_categories || [];
      return list.map((c) => ({ id: c.id, name: c.name, parentId: c.parent_id ?? null }));
    } catch (err) {
      if (err instanceof NotFoundError) return [];
      throw err;
    }
  });
}

export async function getAttributes(categoryId) {
  return cached(`attrs:${categoryId}`, 24 * 3600 * 1000, async () => {
    try {
      const { data } = await get(`/categories/${categoryId}/attributes`);
      return (data || []).map((a) => ({
        id: a.id,
        name: a.display_name || a.name,
        type: a.type, // number | string
        inputType: a.input_type, // select | select-range | text-range | checkbox | ...
        options: a.options || [],
        order: a.order ?? 0,
      }));
    } catch (err) {
      if (err instanceof NotFoundError) return [];
      throw err;
    }
  });
}
