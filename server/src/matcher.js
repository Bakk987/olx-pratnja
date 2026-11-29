// Provjera da li oglas odgovara korisnikovoj pretrazi.
import { getListing } from './olx.js';

export function normalizeText(s) {
  return String(s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'dj')
    .trim();
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Provjera naslova:
 *  - 'phrase' (zadano): riječi upita moraju biti jedna do druge, npr. "golf 7" → "Golf 7", "GOLF-7", "golf7"
 *  - 'words': sve riječi moraju postojati negdje u naslovu (bilo kojim redom)
 *  - 'off': ne provjerava se naslov (samo OLX pretraga)
 */
export function titleMatches(title, q, mode = 'phrase') {
  if (mode === 'off') return true;
  const words = normalizeText(q).split(/[^a-z0-9.]+/).filter(Boolean);
  if (!words.length) return true;
  const t = normalizeText(title);
  const B = '(^|[^a-z0-9])';
  const E = '(?![a-z0-9])';
  if (mode === 'words') return words.every((w) => new RegExp(B + escapeRe(w) + E).test(t));
  return new RegExp(B + words.map(escapeRe).join('[^a-z0-9]*') + E).test(t);
}

function toNumber(v) {
  if (typeof v === 'number') return v;
  const s = String(v).trim();
  // "290.000" -> 290000 (tačke kao separator hiljada), "2,0" -> 2.0
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) return Number(s.replace(/\./g, ''));
  return Number(s.replace(',', '.'));
}

/**
 * Filter atributa (spremljen u pretrazi):
 *   { id, name, inputType, value }          -> select / checkbox
 *   { id, name, inputType, min, max }       -> select-range / text-range
 */
export function attributeMatches(filter, listingAttrs) {
  const attr = listingAttrs.find((a) => Number(a.id) === Number(filter.id));
  if (filter.inputType === 'checkbox') {
    return Boolean(attr && attr.value !== false && attr.value !== 0 && attr.value !== '0' && attr.value !== null);
  }
  if (!attr || attr.value === null || attr.value === undefined || attr.value === '') return false;

  const hasMin = filter.min !== undefined && filter.min !== null && filter.min !== '';
  const hasMax = filter.max !== undefined && filter.max !== null && filter.max !== '';
  if (hasMin || hasMax) {
    const value = toNumber(attr.value);
    if (!Number.isFinite(value)) return false;
    if (hasMin && value < Number(filter.min) - 1e-9) return false;
    if (hasMax && value > Number(filter.max) + 1e-9) return false;
    return true;
  }
  if (filter.value === undefined || filter.value === null || filter.value === '') return true;
  return normalizeText(attr.value) === normalizeText(filter.value);
}

export function activeAttrFilters(searchDef) {
  return (searchDef.attrs || []).filter((f) =>
    f.inputType === 'checkbox'
      ? Boolean(f.value)
      : [f.value, f.min, f.max].some((v) => v !== undefined && v !== null && v !== '')
  );
}

/** Brza provjera samo na osnovu podataka iz rezultata pretrage (bez dodatnog zahtjeva). */
export function basicMatch(searchDef, item) {
  const from = searchDef.priceFrom ? Number(searchDef.priceFrom) : null;
  const to = searchDef.priceTo ? Number(searchDef.priceTo) : null;
  if ((from || to) && !item.price) return false; // "po dogovoru" ne prolazi ako je zadana cijena
  if (from && item.price < from) return false;
  if (to && item.price > to) return false;
  if (searchDef.q && !titleMatches(item.title, searchDef.q, searchDef.titleMode || 'phrase')) return false;
  return true;
}

/**
 * Vraća { match: bool, listing?: detalji } — ako pretraga ima filtere atributa,
 * dohvaća detalje oglasa i provjerava ih.
 */
export async function fullMatch(searchDef, item) {
  if (!basicMatch(searchDef, item)) return { match: false };
  const filters = activeAttrFilters(searchDef);
  if (!filters.length) return { match: true };
  const listing = await getListing(item.id);
  if (!listing) return { match: false };
  return { match: filters.every((f) => attributeMatches(f, listing.attributes)), listing };
}

export function describeSearch(s) {
  const parts = [];
  if (s.q) parts.push(`"${s.q}"`);
  if (s.categoryName) parts.push(s.categoryName);
  if (s.priceFrom || s.priceTo) parts.push(`${s.priceFrom || 0}–${s.priceTo || '∞'} KM`);
  for (const f of activeAttrFilters(s)) {
    if (f.inputType === 'checkbox') parts.push(f.name);
    else if (f.min || f.max) parts.push(`${f.name}: ${f.min || '…'}–${f.max || '…'}`);
    else parts.push(`${f.name}: ${f.value}`);
  }
  return parts.join(', ');
}
