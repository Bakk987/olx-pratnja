import { useEffect, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { collection, doc, addDoc, updateDoc, getDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase.js';
import { useAuth } from '../components/AuthProvider.jsx';
import CategoryPicker from '../components/CategoryPicker.jsx';
import AttributeFilters from '../components/AttributeFilters.jsx';
import ListingCard from '../components/ListingCard.jsx';
import { api } from '../lib/api.js';
import { ago, describeSearch } from '../lib/format.js';

const EMPTY = { name: '', q: '', titleMode: 'phrase', categoryPath: [], priceFrom: '', priceTo: '', attrs: [], active: true };

// Polja koja određuju šta se traži — ako se promijene, server ponovo "upoznaje" postojeće oglase.
const criteria = (s) =>
  JSON.stringify([s.q, s.titleMode, s.categoryId, Number(s.priceFrom) || null, Number(s.priceTo) || null, s.attrs]);

export default function SearchEdit() {
  const { id } = useParams();
  const isNew = !id;
  const { user } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [original, setOriginal] = useState(null);
  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [preview, setPreview] = useState(null);
  const [previewing, setPreviewing] = useState(false);

  useEffect(() => {
    if (isNew) return;
    getDoc(doc(db, 'users', user.uid, 'searches', id)).then((snap) => {
      if (!snap.exists()) return navigate('/');
      const d = snap.data();
      setOriginal({ id: snap.id, ...d });
      setForm({ ...EMPTY, ...d, priceFrom: d.priceFrom ?? '', priceTo: d.priceTo ?? '' });
      setLoading(false);
    });
  }, [id, isNew, user.uid, navigate]);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const leaf = form.categoryPath.at(-1);

  function payload() {
    return {
      name: form.name.trim() || autoName(),
      q: form.q.trim(),
      titleMode: form.titleMode,
      categoryPath: form.categoryPath,
      categoryId: leaf?.id ?? null,
      categoryName: leaf?.name ?? null,
      priceFrom: form.priceFrom === '' ? null : Number(form.priceFrom),
      priceTo: form.priceTo === '' ? null : Number(form.priceTo),
      attrs: form.attrs,
      active: form.active,
    };
  }

  function autoName() {
    const p = [form.q.trim() || leaf?.name || 'Pretraga'];
    if (form.priceTo) p.push(`do ${form.priceTo} KM`);
    return p.join(' ');
  }

  async function runPreview() {
    setPreviewing(true);
    setError(null);
    try {
      setPreview(await api.preview(payload()));
    } catch (e) {
      setError(e.message);
    } finally {
      setPreviewing(false);
    }
  }

  async function save(e) {
    e.preventDefault();
    if (!form.q.trim() && !leaf) return setError('Upišite pojam za pretragu ili odaberite kategoriju.');
    if (form.priceFrom && form.priceTo && Number(form.priceFrom) > Number(form.priceTo)) return setError('Cijena "od" je veća od cijene "do".');
    setSaving(true);
    setError(null);
    try {
      const data = payload();
      if (isNew) {
        await addDoc(collection(db, 'users', user.uid, 'searches'), {
          ...data,
          createdAt: serverTimestamp(),
          initialized: false,
          seenIds: [],
          matchCount: 0,
        });
      } else {
        const reset = criteria(data) !== criteria(original) ? { initialized: false, seenIds: [] } : {};
        await updateDoc(doc(db, 'users', user.uid, 'searches', id), { ...data, ...reset, updatedAt: serverTimestamp() });
      }
      navigate('/');
    } catch (e) {
      setError(e.message);
      setSaving(false);
    }
  }

  if (loading) return <p className="muted">Učitavam…</p>;

  return (
    <>
      <div className="page-head">
        <div>
          <Link to="/" className="muted small">← Pretrage</Link>
          <h1>{isNew ? 'Nova pretraga' : 'Uredi pretragu'}</h1>
        </div>
      </div>

      <form className="card stack" onSubmit={save}>
        <div className="grid-2">
          <label className="field">
            <span>Šta tražite?</span>
            <input value={form.q} onChange={(e) => set({ q: e.target.value })} placeholder='npr. golf 7, iphone 13, stan Sarajevo' autoFocus={isNew} />
          </label>
          <label className="field">
            <span>Naziv pretrage (opcionalno)</span>
            <input value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder={autoName()} />
          </label>
        </div>

        <label className="field">
          <span>Naslov oglasa</span>
          <select value={form.titleMode} onChange={(e) => set({ titleMode: e.target.value })}>
            <option value="phrase">mora sadržavati tačnu frazu (npr. „golf 7" — ne „golf 5 … 7/27")</option>
            <option value="words">mora sadržavati sve riječi, bilo kojim redom</option>
            <option value="off">ne provjeravaj naslov (samo OLX pretraga)</option>
          </select>
        </label>

        <div className="field">
          <span>Kategorija</span>
          <CategoryPicker value={form.categoryPath} onChange={(categoryPath) => set({ categoryPath, attrs: [] })} />
        </div>

        <div className="field">
          <span>Cijena (KM)</span>
          <div className="range">
            <input type="number" min="0" placeholder="od" value={form.priceFrom} onChange={(e) => set({ priceFrom: e.target.value })} />
            <input type="number" min="0" placeholder="do" value={form.priceTo} onChange={(e) => set({ priceTo: e.target.value })} />
          </div>
        </div>

        <fieldset className="filters">
          <legend>Dodatni filteri</legend>
          <AttributeFilters categoryId={leaf?.id} value={form.attrs} onChange={(attrs) => set({ attrs })} />
        </fieldset>

        <label className="check">
          <input type="checkbox" checked={form.active} onChange={(e) => set({ active: e.target.checked })} />
          Aktivna (šalji obavijesti)
        </label>

        {error && <p className="error">{error}</p>}
        <p className="muted small">Sažetak: {describeSearch(payload()) || 'svi oglasi'}</p>

        <div className="row">
          <button className="btn primary" disabled={saving}>{saving ? 'Spremam…' : 'Spremi pretragu'}</button>
          <button type="button" className="btn" onClick={runPreview} disabled={previewing}>
            {previewing ? 'Tražim…' : 'Pogledaj trenutne rezultate'}
          </button>
        </div>
      </form>

      {preview && (
        <section className="section">
          <h2>Trenutno na OLX-u</h2>
          <p className="muted small">
            Od {preview.checked} najnovijih oglasa (OLX je našao ukupno {preview.total}), vašim filterima odgovara {preview.results.length}.
            Ovi oglasi već postoje — obavijest dobijate samo za <strong>nove</strong>.
          </p>
          <div className="listings">
            {preview.results.map((it) => (
              <ListingCard key={it.id} item={it} />
            ))}
          </div>
        </section>
      )}

      {original?.recentMatches?.length > 0 && (
        <section className="section">
          <h2>Pronađeno od kada pratite</h2>
          <div className="listings">
            {original.recentMatches.map((it) => (
              <ListingCard key={it.id} item={it} extra={<div className="muted small">pronađeno {ago(it.foundAt)}</div>} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
