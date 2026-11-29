import { collection, query, orderBy, limit, doc, updateDoc, deleteDoc, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase.js';
import { useAuth } from '../components/AuthProvider.jsx';
import { useCollection } from '../lib/hooks.js';
import { ago } from '../lib/format.js';

const ICON = { new_listing: '🆕', price_change: '💰', target_reached: '🎯', listing_removed: '🚫' };

export default function Notifications() {
  const { user } = useAuth();
  const col = collection(db, 'users', user.uid, 'notifications');
  const { docs, loading } = useCollection(query(col, orderBy('createdAt', 'desc'), limit(200)), [user.uid]);

  async function markAll() {
    const batch = writeBatch(db);
    docs.filter((n) => !n.read).forEach((n) => batch.update(doc(col, n.id), { read: true }));
    await batch.commit();
  }
  async function clearAll() {
    if (!confirm('Obrisati sve obavijesti?')) return;
    const batch = writeBatch(db);
    docs.slice(0, 450).forEach((n) => batch.delete(doc(col, n.id)));
    await batch.commit();
  }

  return (
    <>
      <div className="page-head">
        <h1>Obavijesti</h1>
        {docs.length > 0 && (
          <div className="row">
            <button className="btn small" onClick={markAll}>Označi sve kao pročitano</button>
            <button className="btn small danger" onClick={clearAll}>Obriši sve</button>
          </div>
        )}
      </div>
      {loading ? (
        <p className="muted">Učitavam…</p>
      ) : docs.length === 0 ? (
        <div className="empty">
          <h3>Nema obavijesti</h3>
          <p className="muted">Ovdje će se pojaviti novi oglasi i promjene cijena.</p>
        </div>
      ) : (
        <ul className="notif-list">
          {docs.map((n) => (
            <li key={n.id} className={n.read ? '' : 'unread'}>
              <span className="notif-icon">{ICON[n.type] || '🔔'}</span>
              {n.image && <img src={n.image} alt="" />}
              <div className="notif-body">
                <a
                  href={n.url || '#'}
                  target={n.url ? '_blank' : undefined}
                  rel="noreferrer"
                  onClick={() => !n.read && updateDoc(doc(col, n.id), { read: true })}
                >
                  <strong>{n.title}</strong>
                </a>
                <p className="small">{n.body}</p>
                <span className="muted small">{ago(n.createdAt)}</span>
              </div>
              <div className="notif-actions">
                {!n.read && (
                  <button className="btn link small" onClick={() => updateDoc(doc(col, n.id), { read: true })}>pročitano</button>
                )}
                <button className="btn link small" onClick={() => deleteDoc(doc(col, n.id))} aria-label="Obriši">✕</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
