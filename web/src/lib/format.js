export const km = (n) => (n ? `${Number(n).toLocaleString('bs-BA')} KM` : 'Po dogovoru');

export function toDate(v) {
  if (!v) return null;
  if (typeof v.toDate === 'function') return v.toDate();
  return new Date(v);
}

export function ago(v) {
  const d = toDate(v);
  if (!d) return 'nikad';
  const s = Math.round((Date.now() - d.getTime()) / 1000);
  if (s < 60) return 'upravo';
  const m = Math.round(s / 60);
  if (m < 60) return `prije ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `prije ${h} h`;
  const days = Math.round(h / 24);
  if (days < 30) return `prije ${days} d`;
  return d.toLocaleDateString('bs-BA');
}

export const dateTime = (v) => toDate(v)?.toLocaleString('bs-BA', { dateStyle: 'medium', timeStyle: 'short' }) ?? '';

export function describeSearch(s) {
  const parts = [];
  if (s.q) parts.push(`"${s.q}"`);
  if (s.categoryName) parts.push(s.categoryName);
  if (s.priceFrom || s.priceTo) parts.push(`${s.priceFrom || 0} – ${s.priceTo || '∞'} KM`);
  for (const f of s.attrs || []) {
    if (f.inputType === 'checkbox') {
      if (f.value) parts.push(f.name);
    } else if (f.min || f.max) parts.push(`${f.name}: ${f.min || '…'}–${f.max || '…'}`);
    else if (f.value) parts.push(`${f.name}: ${f.value}`);
  }
  return parts.join(' · ');
}
