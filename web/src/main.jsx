import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import './styles.css';
import { isConfigured } from './lib/firebase.js';

function NotConfigured() {
  return (
    <div className="auth-page">
      <div className="auth-card">
        <h1>Firebase nije podešen</h1>
        <p>
          Kopirajte <code>web/.env.example</code> u <code>web/.env</code> i upišite podatke svog Firebase projekta, pa ponovo
          pokrenite <code>npm run dev</code>. Detalji su u README.md.
        </p>
      </div>
    </div>
  );
}

async function start() {
  const root = createRoot(document.getElementById('root'));
  if (!isConfigured) return root.render(<NotConfigured />);

  const { AuthProvider, useAuth } = await import('./components/AuthProvider.jsx');
  const { default: Layout } = await import('./components/Layout.jsx');
  const { default: Login } = await import('./pages/Login.jsx');
  const { default: Searches } = await import('./pages/Searches.jsx');
  const { default: SearchEdit } = await import('./pages/SearchEdit.jsx');
  const { default: Tracked } = await import('./pages/Tracked.jsx');
  const { default: TrackedDetail } = await import('./pages/TrackedDetail.jsx');
  const { default: Notifications } = await import('./pages/Notifications.jsx');
  const { default: Settings } = await import('./pages/Settings.jsx');

  function App() {
    const { user, loading } = useAuth();
    if (loading) return <div className="splash">Učitavam…</div>;
    if (!user) return <Login />;
    return (
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Searches />} />
          <Route path="pretrage/nova" element={<SearchEdit />} />
          <Route path="pretrage/:id" element={<SearchEdit />} />
          <Route path="pracenje" element={<Tracked />} />
          <Route path="pracenje/:id" element={<TrackedDetail />} />
          <Route path="obavijesti" element={<Notifications />} />
          <Route path="postavke" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    );
  }

  root.render(
    <StrictMode>
      <BrowserRouter>
        <AuthProvider>
          <App />
        </AuthProvider>
      </BrowserRouter>
    </StrictMode>
  );
}

start();
