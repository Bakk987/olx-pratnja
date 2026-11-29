import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';

/**
 * Kaskadni izbor kategorije (Vozila → Automobili ...).
 * value: [{id, name}, ...] — putanja od vrha do odabrane kategorije
 */
export default function CategoryPicker({ value = [], onChange }) {
  const [levels, setLevels] = useState([]); // liste opcija po nivoima
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const lists = [await api.categories()];
        for (const sel of value) {
          const children = await api.categories(sel.id);
          if (!children.length) break;
          lists.push(children);
        }
        if (!cancelled) setLevels(lists);
      } catch (e) {
        if (!cancelled) setError(e.message);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value.map((v) => v.id).join('/')]);

  function select(levelIndex, id) {
    const opt = levels[levelIndex].find((c) => String(c.id) === String(id));
    const path = value.slice(0, levelIndex);
    if (opt) path.push({ id: opt.id, name: opt.name });
    onChange(path);
  }

  if (error) return <p className="error">Kategorije: {error}</p>;
  if (!levels.length) return <p className="muted">Učitavam kategorije…</p>;

  return (
    <div className="cat-picker">
      {levels.map((opts, i) => (
        <select key={i} value={value[i]?.id ?? ''} onChange={(e) => select(i, e.target.value)}>
          <option value="">{i === 0 ? 'Sve kategorije' : 'Sve u ovoj kategoriji'}</option>
          {opts.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      ))}
    </div>
  );
}
