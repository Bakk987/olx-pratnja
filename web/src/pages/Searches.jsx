import { useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, query, orderBy, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { db } from '../lib/firebase.js';
import { useAuth } from '../components/AuthProvider.jsx';
import { useCollection } from '../lib/hooks.js';
import { ago, describeSearch } from '../lib/format.js';
import { api } from '../lib/api.js';

export default function Searches() {
  const { user } = useAuth();
  const { docs, loading, error } = useCollection(
    query(collection(db, 'users', user.uid, 'searches'), orderBy('createdAt', 'desc')),
    [user.uid]
  );
  const [checking, setChecking] = useState(false);
  const [checkMsg, setCheckMsg] = useState(null);

  async function checkNow() {
    setChecking(true);
    setCheckMsg(null);
    try {
      const r = await api.checkNow();
      setCheckMsg(`Provjereno: ${r.searches} pretraga, ${r.tracked} oglasa. Novih pogodaka: ${r.newMatches}.`);
    } catch (e) {
      setCheckMsg(e.message);
    } finally {
      setChecking(false);
    }
  }

  const ref = (id) => doc(db, 'users', user.uid, 'searches', id);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Moje pretrage</h1>
          <p className="muted">Dobit ćete obavijest za svaki novi oglas koji odgovara pretrazi.</p>
        </div>
        <div className="row">
          <button className="btn" onClick={checkNow} disabled={checking}>
            {checking ? 'Provjeravam…' : 'Provjeri sada'}
          </button>
          <Link to="/pretrage/nova" className="btn primary">+ Nova pretraga</Link>
        </div>
      </div>
      {checkMsg && <p className="notice">{checkMsg}</p>}
      {error && <p className="error">{error.message}</p>}
      {loading ? (
        <p className="muted">Učitavam…</p>
      ) : docs.length === 0 ? (
        <div className="empty">
          <h3>Još nemate pretraga</h3>
          <p className="muted">Npr. „golf 7", kategorija Automobili, do 15.000 KM, kubikaža 2.0, mjenjač manuelni.</p>
          <Link to="/pretrage/nova" className="btn primary">Napravi prvu pretragu</Link>
        </div>
      ) : (
        <div className="cards">
          {docs.map((s) => (
            <div key={s.id} className={`card search-card ${s.active ? '' : 'paused'}`}>
              <div className="search-card-main">
                <Link to={`/pretrage/${s.id}`} className="card-title">
                  {s.name || s.q || 'Pretraga'}
                </Link>
                <p className="muted small">{describeSearch(s) || 'Svi oglasi'}</p>
                <p className="small">
                  <span className={`dot-status ${s.active ? 'on' : 'off'}`} />
                  {s.active ? 'Aktivna' : 'Pauzirana'} · pronađeno novih: <strong>{s.matchCount || 0}</strong> · provjereno{' '}
                  {ago(s.lastCheckedAt)}
                  {s.lastError && <span className="error"> · greška: {s.lastError}</span>}
                </p>
                {s.recentMatches?.length > 0 && (
                  <div className="mini-thumbs">
                    {s.recentMatches.slice(0, 6).map((m) => (
                      <a key={m.id} href={m.url} target="_blank" rel="noreferrer" title={`${m.title} — ${m.displayPrice}`}>
                        {m.image ? <img src={m.image} alt="" /> : <span>{m.displayPrice}</span>}
                      </a>
                    ))}
                  </div>
                )}
              </div>
              <div className="card-actions">
                <label className="switch" title={s.active ? 'Pauziraj' : 'Aktiviraj'}>
                  <input type="checkbox" checked={!!s.active} onChange={(e) => updateDoc(ref(s.id), { active: e.target.checked })} />
                  <span />
                </label>
                <Link to={`/pretrage/${s.id}`} className="btn small">Uredi</Link>
                <button
                  className="btn small danger"
                  onClick={() => confirm(`Obrisati pretragu "${s.name || s.q}"?`) && deleteDoc(ref(s.id))}
                >
                  Obriši
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
