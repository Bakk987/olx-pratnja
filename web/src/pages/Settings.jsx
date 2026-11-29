import { useEffect, useState } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase.js';
import { useAuth } from '../components/AuthProvider.jsx';
import { enablePush, disablePush, pushEnabledHere, pushSupported } from '../lib/push.js';
import { api } from '../lib/api.js';

export default function Settings() {
  const { user, profile } = useAuth();
  const settings = { push: true, email: false, ...(profile?.settings || {}) };
  const [here, setHere] = useState(pushEnabledHere());
  const [supported, setSupported] = useState(null);
  const [server, setServer] = useState(null);
  const [msg, setMsg] = useState(null);
  const [emailAddress, setEmailAddress] = useState(settings.emailAddress || '');

  useEffect(() => {
    pushSupported().then(setSupported);
    api.health().then(setServer).catch(() => setServer({ ok: false }));
  }, []);

  const ref = doc(db, 'users', user.uid);
  const saveSettings = (patch) => updateDoc(ref, { settings: { ...settings, ...patch } });

  async function togglePushHere() {
    setMsg(null);
    try {
      if (here) {
        await disablePush(user.uid);
        setHere(false);
      } else {
        await enablePush(user.uid);
        setHere(true);
        setMsg('Push obavijesti su uključene na ovom uređaju.');
      }
    } catch (e) {
      setMsg(e.message);
    }
  }

  async function testNotification() {
    const reg = await navigator.serviceWorker.getRegistration('/sw.js');
    reg?.showNotification('Test obavijest', { body: 'Ovako će izgledati obavijest za novi oglas.', icon: '/icon.svg' });
  }

  return (
    <>
      <div className="page-head">
        <h1>Postavke</h1>
      </div>

      <div className="card stack">
        <h3>Nalog</h3>
        <p>
          {user.displayName && <strong>{user.displayName} · </strong>}
          {user.email}
        </p>
      </div>

      <div className="card stack section">
        <h3>Push obavijesti (preglednik / mobitel)</h3>
        {supported === false ? (
          <p className="muted">
            Ovaj preglednik ne podržava push obavijesti ili VAPID ključ nije postavljen. Na iPhone-u: dodajte aplikaciju na
            početni ekran (Share → Add to Home Screen), pa je otvorite odatle.
          </p>
        ) : (
          <>
            <label className="check">
              <input type="checkbox" checked={settings.push} onChange={(e) => saveSettings({ push: e.target.checked })} />
              Šalji push obavijesti (na sve uređaje na kojima sam ih uključio)
            </label>
            <div className="row">
              <button className={`btn ${here ? '' : 'primary'}`} onClick={togglePushHere}>
                {here ? 'Isključi na ovom uređaju' : 'Uključi na ovom uređaju'}
              </button>
              {here && (
                <button className="btn" onClick={testNotification}>Pošalji test</button>
              )}
            </div>
            <p className="muted small">Uređaja s uključenim obavijestima: {profile?.fcmTokens?.length || 0}</p>
          </>
        )}
        {msg && <p className="notice">{msg}</p>}
      </div>

      <div className="card stack section">
        <h3>Email obavijesti</h3>
        {server && !server.emailEnabled && (
          <p className="muted small">Server trenutno nema podešen SMTP, pa se emailovi ne šalju (vidi README).</p>
        )}
        <label className="check">
          <input type="checkbox" checked={settings.email} onChange={(e) => saveSettings({ email: e.target.checked })} />
          Šalji obavijesti i na email
        </label>
        <label className="field">
          <span>Email adresa (prazno = {user.email})</span>
          <div className="row">
            <input type="email" value={emailAddress} onChange={(e) => setEmailAddress(e.target.value)} placeholder={user.email} />
            <button className="btn" onClick={() => saveSettings({ emailAddress: emailAddress.trim() || null })}>Spremi</button>
          </div>
        </label>
      </div>

      <div className="card stack section">
        <h3>Server</h3>
        <p className="small">
          {server === null
            ? 'Provjeravam…'
            : server.ok
              ? `✅ Server radi · OLX se provjerava svakih ${server.intervalMinutes} min.`
              : '⚠️ Server nije dostupan — pretrage se trenutno ne provjeravaju.'}
        </p>
      </div>
    </>
  );
}
