import { useState } from 'react';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  updateProfile,
} from 'firebase/auth';
import { auth } from '../lib/firebase.js';

const MESSAGES = {
  'auth/invalid-credential': 'Pogrešan email ili lozinka.',
  'auth/user-not-found': 'Korisnik ne postoji.',
  'auth/wrong-password': 'Pogrešna lozinka.',
  'auth/email-already-in-use': 'Ovaj email je već registrovan.',
  'auth/weak-password': 'Lozinka mora imati najmanje 6 znakova.',
  'auth/invalid-email': 'Neispravan email.',
  'auth/popup-closed-by-user': 'Prijava je prekinuta.',
  'auth/too-many-requests': 'Previše pokušaja, pokušajte kasnije.',
};
const msg = (e) => MESSAGES[e.code] || e.message;

export default function Login() {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [info, setInfo] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'login') await signInWithEmailAndPassword(auth, email, password);
      else {
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        if (name) await updateProfile(cred.user, { displayName: name });
      }
    } catch (err) {
      setError(msg(err));
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    setError(null);
    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
    } catch (err) {
      setError(msg(err));
    }
  }

  async function reset() {
    if (!email) return setError('Upišite email pa kliknite ponovo.');
    try {
      await sendPasswordResetEmail(auth, email);
      setInfo('Poslali smo link za promjenu lozinke na vaš email.');
    } catch (err) {
      setError(msg(err));
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-brand">
          <img src="/icon.svg" alt="" width="44" height="44" />
          <div>
            <h1>OLX Praćenje</h1>
            <p className="muted">Obavijest čim se na OLX.ba pojavi ono što tražite.</p>
          </div>
        </div>

        <div className="tabs">
          <button className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>Prijava</button>
          <button className={mode === 'register' ? 'active' : ''} onClick={() => setMode('register')}>Registracija</button>
        </div>

        <form onSubmit={submit} className="stack">
          {mode === 'register' && (
            <label className="field">
              <span>Ime</span>
              <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
            </label>
          )}
          <label className="field">
            <span>Email</span>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          </label>
          <label className="field">
            <span>Lozinka</span>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            />
          </label>
          {error && <p className="error">{error}</p>}
          {info && <p className="success">{info}</p>}
          <button className="btn primary" disabled={busy}>
            {busy ? '…' : mode === 'login' ? 'Prijavi se' : 'Napravi nalog'}
          </button>
        </form>

        <div className="divider">ili</div>
        <button className="btn" onClick={google}>Nastavi s Google računom</button>
        {mode === 'login' && (
          <button className="btn link" onClick={reset}>Zaboravili ste lozinku?</button>
        )}
      </div>
    </div>
  );
}
