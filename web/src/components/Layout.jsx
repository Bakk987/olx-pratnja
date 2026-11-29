import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { signOut } from 'firebase/auth';
import { collection, query, orderBy, limit } from 'firebase/firestore';
import { auth, db } from '../lib/firebase.js';
import { useAuth } from './AuthProvider.jsx';
import { useCollection } from '../lib/hooks.js';

export default function Layout() {
  const { user } = useAuth();
  const { docs: notifs, loading } = useCollection(
    query(collection(db, 'users', user.uid, 'notifications'), orderBy('createdAt', 'desc'), limit(50)),
    [user.uid]
  );
  const unread = notifs.filter((n) => !n.read).length;

  // Toast za nove obavijesti dok je aplikacija otvorena
  const seen = useRef(null);
  const [toast, setToast] = useState(null);
  useEffect(() => {
    if (loading) return;
    const ids = new Set(notifs.map((n) => n.id));
    if (seen.current) {
      const fresh = notifs.find((n) => !seen.current.has(n.id) && !n.read);
      if (fresh) setToast(fresh);
    }
    seen.current = ids;
  }, [notifs, loading]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 8000);
    return () => clearTimeout(t);
  }, [toast]);

  return (
    <div className="app">
      <header className="topbar">
        <NavLink to="/" className="brand">
          <img src="/icon.svg" alt="" width="28" height="28" />
          <span>OLX Praćenje</span>
        </NavLink>
        <nav className="nav">
          <NavLink to="/" end>Pretrage</NavLink>
          <NavLink to="/pracenje">Cijene</NavLink>
          <NavLink to="/obavijesti">
            Obavijesti{unread > 0 && <span className="badge">{unread}</span>}
          </NavLink>
          <NavLink to="/postavke">Postavke</NavLink>
        </nav>
        <button className="btn ghost small" onClick={() => signOut(auth)} title={user.email}>
          Odjava
        </button>
      </header>
      <main className="container">
        <Outlet />
      </main>
      {toast && (
        <a className="toast" href={toast.url || '/obavijesti'} target={toast.url ? '_blank' : undefined} rel="noreferrer" onClick={() => setToast(null)}>
          {toast.image && <img src={toast.image} alt="" />}
          <div>
            <strong>{toast.title}</strong>
            <p>{toast.body}</p>
          </div>
        </a>
      )}
    </div>
  );
}
