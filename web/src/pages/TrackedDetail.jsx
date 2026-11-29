import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase.js';
import { useAuth } from '../components/AuthProvider.jsx';
import { useDocument } from '../lib/hooks.js';
import { km, dateTime, ago } from '../lib/format.js';
import PriceChart from '../components/PriceChart.jsx';
import { PriceDelta } from './Tracked.jsx';

export default function TrackedDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const ref = doc(db, 'users', user.uid, 'tracked', id);
  const { data: t, loading } = useDocument(ref, [user.uid, id]);
  const [target, setTarget] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (t) setTarget(t.targetPrice ?? '');
  }, [t?.targetPrice]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) return <p className="muted">Učitavam…</p>;
  if (!t) return <p>Oglas nije pronađen. <Link to="/pracenje">Nazad</Link></p>;

  async function save(patch) {
    await updateDoc(ref, patch);
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  }

  const history = [...(t.priceHistory || [])].reverse();

  return (
    <>
      <div className="page-head">
        <div>
          <Link to="/pracenje" className="muted small">← Praćenje cijena</Link>
          <h1>{t.title}</h1>
          <a href={t.url} target="_blank" rel="noreferrer">Otvori na OLX.ba ↗</a>
        </div>
      </div>

      <div className="detail-grid">
        <div className="card">
          {t.image && <img src={t.image} alt="" className="detail-img" />}
          <div className="stats">
            <div><span className="muted small">Trenutna</span><strong>{km(t.currentPrice)}</strong></div>
            <div><span className="muted small">Početna</span><strong>{km(t.initialPrice)}</strong></div>
            <div><span className="muted small">Najniža</span><strong>{km(t.lowestPrice || t.currentPrice)}</strong></div>
          </div>
          <p><PriceDelta from={t.initialPrice} to={t.currentPrice} /></p>
          <p className="muted small">
            {t.active ? `Aktivno praćenje · provjereno ${ago(t.lastCheckedAt)}` : 'Oglas više nije aktivan — praćenje zaustavljeno.'}
          </p>
        </div>

        <div className="card stack">
          <h3>Postavke obavijesti</h3>
          <label className="field">
            <span>Javi mi kad</span>
            <select value={t.notifyOn || 'any'} onChange={(e) => save({ notifyOn: e.target.value })}>
              <option value="any">se cijena promijeni (gore ili dolje)</option>
              <option value="down">cijena padne</option>
            </select>
          </label>
          <label className="field">
            <span>Ciljna cijena (KM) — posebna obavijest kad cijena padne na ovo ili ispod</span>
            <div className="row">
              <input type="number" min="0" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="npr. 14000" />
              <button className="btn" onClick={() => save({ targetPrice: target === '' ? null : Number(target) })}>Spremi</button>
            </div>
          </label>
          <label className="check">
            <input type="checkbox" checked={!!t.active} onChange={(e) => save({ active: e.target.checked })} />
            Prati ovaj oglas
          </label>
          {saved && <p className="success small">Spremljeno.</p>}
        </div>
      </div>

      <section className="card section">
        <h3>Historija cijene</h3>
        <PriceChart history={t.priceHistory} target={t.targetPrice} />
        <table className="table">
          <thead>
            <tr><th>Datum</th><th>Cijena</th><th>Promjena</th></tr>
          </thead>
          <tbody>
            {history.map((h, i) => {
              const prev = history[i + 1];
              return (
                <tr key={h.at}>
                  <td>{dateTime(h.at)}</td>
                  <td>{km(h.price)}</td>
                  <td>{prev ? <PriceDelta from={prev.price} to={h.price} /> : <span className="muted">početak praćenja</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </>
  );
}
