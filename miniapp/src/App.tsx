import { useEffect, type ReactNode } from 'react';
import { HashRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { StoreProvider, useStore } from './store';
import { tg } from './tg';
import Home from './pages/Home';
import Loads from './pages/Loads';
import LoadDetail from './pages/LoadDetail';
import Saved from './pages/Saved';
import Subscriptions from './pages/Subscriptions';
import Dashboard from './pages/admin/Dashboard';
import AdminLoads from './pages/admin/AdminLoads';
import LoadForm from './pages/admin/LoadForm';
import Users from './pages/admin/Users';
import Regions from './pages/admin/Regions';
import Settings from './pages/admin/Settings';
import DictEdit from './pages/admin/DictEdit';

/** Kanal postidan "?startapp=load_123" bilan kelinsa — darhol o'sha yukni ochamiz */
function StartParam() {
  const nav = useNavigate();
  useEffect(() => {
    const p = tg?.initDataUnsafe?.start_param;
    const m = p?.match(/^load_(\d+)$/);
    if (m) nav(`/load/${m[1]}`, { replace: true });
  }, [nav]);
  return null;
}

function AdminOnly({ children }: { children: ReactNode }) {
  const { me, meError } = useStore();
  if (meError) return <div className="page"><div className="error">{meError}</div></div>;
  if (!me) return <div className="page"><div className="skeleton" style={{ height: 160 }} /></div>;
  if (!me.isAdmin) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function Blocked() {
  const { meError } = useStore();
  if (!meError) return null;
  // 401/403: Telegram tashqarisida ochilgan yoki bloklangan
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'var(--bg)', zIndex: 50, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, textAlign: 'center' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <b style={{ fontSize: 18 }}>Kirib bo‘lmadi</b>
        <span style={{ color: 'var(--muted)', fontSize: 14 }}>{meError}. Ilovani bot orqali qayta oching.</span>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <HashRouter>
        <StartParam />
        <Blocked />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/loads" element={<Loads />} />
          <Route path="/load/:id" element={<LoadDetail />} />
          <Route path="/saved" element={<Saved />} />
          <Route path="/subscriptions" element={<Subscriptions />} />
          <Route path="/admin" element={<AdminOnly><Dashboard /></AdminOnly>} />
          <Route path="/admin/loads" element={<AdminOnly><AdminLoads /></AdminOnly>} />
          <Route path="/admin/new" element={<AdminOnly><LoadForm /></AdminOnly>} />
          <Route path="/admin/edit/:id" element={<AdminOnly><LoadForm /></AdminOnly>} />
          <Route path="/admin/users" element={<AdminOnly><Users /></AdminOnly>} />
          <Route path="/admin/regions" element={<AdminOnly><Regions /></AdminOnly>} />
          <Route path="/admin/settings" element={<AdminOnly><Settings /></AdminOnly>} />
          <Route path="/admin/dict/:kind" element={<AdminOnly><DictEdit /></AdminOnly>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </HashRouter>
    </StoreProvider>
  );
}
