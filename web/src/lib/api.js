import { auth } from './firebase.js';

const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

async function request(method, path, body) {
  const token = await auth.currentUser?.getIdToken();
  const res = await fetch(`${BASE}/api${path}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* prazan odgovor */
  }
  if (!res.ok) throw new Error(data?.error || `Greška servera (${res.status})`);
  return data;
}

export const api = {
  categories: (parent) => request('GET', `/categories${parent ? `?parent=${parent}` : ''}`),
  attributes: (categoryId) => request('GET', `/categories/${categoryId}/attributes`),
  preview: (search) => request('POST', '/preview', search),
  listing: (input) => request('GET', `/listing?input=${encodeURIComponent(input)}`),
  checkNow: () => request('POST', '/check-now'),
  health: () => fetch(`${BASE}/api/health`).then((r) => r.json()),
};
