import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';

const VISIBLE = 10;

/**
 * Dinamički filteri za odabranu kategoriju (gorivo, transmisija, kubikaža, godište...).
 * value: [{id, name, inputType, value?, min?, max?}]
 */
export default function AttributeFilters({ categoryId, value = [], onChange }) {
  const [attrs, setAttrs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    if (!categoryId) {
      setAttrs([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    api
      .attributes(categoryId)
      .then((a) => !cancelled && setAttrs(a.filter((x) => ['select', 'select-range', 'text-range', 'checkbox'].includes(x.inputType))))
      .catch(() => !cancelled && setAttrs([]))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [categoryId]);

  if (!categoryId) return <p className="muted small">Odaberite kategoriju da biste dobili dodatne filtere (npr. gorivo, mjenjač, kubikaža).</p>;
  if (loading) return <p className="muted small">Učitavam filtere…</p>;
  if (!attrs.length) return <p className="muted small">Ova kategorija nema dodatnih filtera.</p>;

  const get = (id) => value.find((f) => f.id === id) || {};
  function set(attr, patch) {
    const current = get(attr.id);
    const next = { id: attr.id, name: attr.name, inputType: attr.inputType, ...current, ...patch };
    const empty = attr.inputType === 'checkbox' ? !next.value : ![next.value, next.min, next.max].some((v) => v !== undefined && v !== '');
    const rest = value.filter((f) => f.id !== attr.id);
    onChange(empty ? rest : [...rest, next]);
  }

  const active = new Set(value.map((f) => f.id));
  const sorted = [...attrs].sort((a, b) => (active.has(b.id) ? 1 : 0) - (active.has(a.id) ? 1 : 0));
  const nonCheck = sorted.filter((a) => a.inputType !== 'checkbox');
  const checks = sorted.filter((a) => a.inputType === 'checkbox');
  const shown = showAll ? nonCheck : nonCheck.slice(0, VISIBLE);

  return (
    <div>
      <div className="attr-grid">
        {shown.map((a) => {
          const f = get(a.id);
          if (a.inputType === 'select') {
            return (
              <label key={a.id} className="field">
                <span>{a.name}</span>
                <select value={f.value || ''} onChange={(e) => set(a, { value: e.target.value })}>
                  <option value="">Svejedno</option>
                  {a.options.map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
              </label>
            );
          }
          if (a.inputType === 'select-range') {
            const opts = [...a.options].sort((x, y) => Number(x) - Number(y));
            return (
              <div key={a.id} className="field">
                <span>{a.name}</span>
                <div className="range">
                  <select value={f.min || ''} onChange={(e) => set(a, { min: e.target.value })}>
                    <option value="">od</option>
                    {opts.map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </select>
                  <select value={f.max || ''} onChange={(e) => set(a, { max: e.target.value })}>
                    <option value="">do</option>
                    {opts.map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </select>
                </div>
              </div>
            );
          }
          return (
            <div key={a.id} className="field">
              <span>{a.name}</span>
              <div className="range">
                <input type="number" placeholder="od" value={f.min || ''} onChange={(e) => set(a, { min: e.target.value })} />
                <input type="number" placeholder="do" value={f.max || ''} onChange={(e) => set(a, { max: e.target.value })} />
              </div>
            </div>
          );
        })}
      </div>
      {showAll && checks.length > 0 && (
        <div className="checks">
          {checks.map((a) => (
            <label key={a.id} className="check">
              <input type="checkbox" checked={Boolean(get(a.id).value)} onChange={(e) => set(a, { value: e.target.checked })} />
              {a.name}
            </label>
          ))}
        </div>
      )}
      {(nonCheck.length > VISIBLE || checks.length > 0) && (
        <button type="button" className="btn link" onClick={() => setShowAll(!showAll)}>
          {showAll ? 'Prikaži manje filtera' : `Prikaži sve filtere (${attrs.length})`}
        </button>
      )}
    </div>
  );
}
