import { useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, query, orderBy, doc, setDoc, getDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase.js';
import { useAuth } from '../components/AuthProvider.jsx';
import { useCollection } from '../lib/hooks.js';
import { api } from '../lib/api.js';
import { km, ago } from '../lib/format.js';
import ListingCard from '../components/ListingCard.jsx';

export function PriceDelta({ from, to }) {
  if (!from || !to || from === to) return null;
  const diff = to - from;
  const pct = Math.round((Math.abs(diff) / from) * 100);
  return (
    <span className={`delta ${diff < 0 ? 'down' : 'up'}`}>
      {diff < 0 ? '▼' : '▲'} {km(Math.abs(diff))} ({pct}%)
    </span>
  );
}

export default function Tracked() {
  const { user } = useAuth();
  const { docs, loading } = useCollection(
    query(collection(db, 'users', user.uid, 'tracked'), orderBy('addedAt', 'desc')),
    [user.uid]
  );
  const [input, setInput] = useState('');
  const [target, setTarget] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function add(e) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const l = await api.listing(input);
      const ref = doc(db, 'users', user.uid, 'tracked', l.id);
      if ((await getDoc(ref)).exists()) throw new Error('Ovaj oglas već pratite.');
      await setDoc(ref, {
        listingId: l.id,
        title: l.title,
        url: l.url,
        image: l.image,
        displayPrice: l.displayPrice,
        initialPrice: l.price,
        currentPrice: l.price,
        lowestPrice: l.price,
        priceHistory: [{ price: l.price, at: Date.now() }],
        targetPrice: target ? Number(target) : null,
        notifyOn: 'any',
        active: l.status === 'active',
        status: l.status,
        addedAt: serverTimestamp(),
      });
      setInput('');
      setTarget('');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Praćenje cijena</h1>
          <p className="muted">Zalijepite link oglasa s OLX.ba — javit ćemo vam kad se cijena promijeni ili oglas nestane.</p>
        </div>
      </div>

      <form className="card add-tracked" onSubmit={add}>
        <input
          required
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="https://olx.ba/artikal/... ili ID oglasa"
        />
        <input type="number" min="0" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="Ciljna cijena (opc.)" />
        <button className="btn primary" disabled={busy}>{busy ? 'Dodajem…' : 'Prati cijenu'}</button>
        {error && <p className="error full">{error}</p>}
      </form>

      {loading ? (
        <p className="muted">Učitavam…</p>
      ) : docs.length === 0 ? (
        <div className="empty">
          <h3>Ne pratite nijedan oglas</h3>
          <p className="muted">Otvorite oglas na OLX.ba, kopirajte link iz adresne trake i zalijepite ga iznad.</p>
        </div>
      ) : (
        <div className="listings">
          {docs.map((t) => (
            <ListingCard
              key={t.id}
              item={{ ...t, displayPrice: t.displayPrice || km(t.currentPrice) }}
              extra={
                <div className="small stack-tight">
                  <div>
                    <PriceDelta from={t.initialPrice} to={t.currentPrice} />
                    {t.targetPrice ? <span className="muted"> · cilj {km(t.targetPrice)}</span> : null}
                  </div>
                  <div className="muted">
                    {t.active ? `provjereno ${ago(t.lastCheckedAt)}` : <span className="error">oglas više nije aktivan</span>} ·{' '}
                    {(t.priceHistory?.length || 1) - 1} promjena
                  </div>
                </div>
              }
              actions={
                <>
                  <Link className="btn small" to={`/pracenje/${t.id}`}>Detalji</Link>
                  <button
                    className="btn small danger"
                    onClick={() => confirm('Prestati pratiti ovaj oglas?') && deleteDoc(doc(db, 'users', user.uid, 'tracked', t.id))}
                  >
                    Ukloni
                  </button>
                </>
              }
            />
          ))}
        </div>
      )}
    </>
  );
}
