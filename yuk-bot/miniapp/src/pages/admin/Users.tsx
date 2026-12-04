import { useEffect, useState } from 'react';
import { api, qs } from '../../api';
import { I } from '../../components/Icons';
import { AdminNav, Empty, ErrorBox, Header, Sheet, Skeleton, useFetch } from '../../components/ui';
import { ago } from '../../format';
import { alertMsg, confirm, haptic, openTelegram } from '../../tg';
import type { AdminUser, Stats } from '../../types';

const initials = (u: AdminUser) =>
  ((u.firstName?.[0] ?? '') + (u.lastName?.[0] ?? '') || u.username?.slice(0, 2) || '?').toUpperCase();

export default function Users() {
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [sel, setSel] = useState<AdminUser | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 300);
    return () => clearTimeout(t);
  }, [q]);

  const stats = useFetch(() => api.get<Stats>('/admin/stats'));
  const users = useFetch(() => api.get<AdminUser[]>('/admin/users' + qs({ q: debounced })), [debounced]);

  const setBlocked = async (u: AdminUser, blocked: boolean) => {
    if (blocked && !(await confirm(`${u.firstName ?? 'Foydalanuvchi'} bloklansinmi? U botdan foydalana olmaydi.`))) return;
    try {
      await api.post(`/admin/users/${u.id}/block`, { blocked });
      haptic.ok();
      setSel(null);
      users.reload();
      stats.reload();
    } catch (e) {
      alertMsg((e as Error).message);
    }
  };

  return (
    <div className="page">
      <Header title="Foydalanuvchilar" />
      <div className="stat-grid" style={{ ['--cols' as string]: 3 }}>
        <div className="stat dark"><span>Jami</span><b style={{ fontSize: 22 }}>{stats.data?.users ?? '—'}</b></div>
        <div className="stat"><span>Bugun yangi</span><b style={{ fontSize: 22, color: 'var(--green)' }}>{stats.data?.usersToday ?? '—'}</b></div>
        <div className="stat"><span>Bloklangan</span><b style={{ fontSize: 22, color: 'var(--red)' }}>{stats.data?.blocked ?? '—'}</b></div>
      </div>
      <label className="search">
        <I.search size={18} />
        <input placeholder="Ism, @username yoki telefon" aria-label="Foydalanuvchini qidirish" value={q} onChange={(e) => setQ(e.target.value)} />
      </label>

      {users.error && <ErrorBox msg={users.error} retry={users.reload} />}
      {users.loading && !users.data && <Skeleton h={66} n={4} />}
      {users.data?.length === 0 && <Empty>Foydalanuvchi topilmadi</Empty>}
      {users.data && users.data.length > 0 && (
        <div className="list">
          {users.data.map((u) => (
            <button key={u.id} className="row" onClick={() => setSel(u)}>
              <span className="avatar" style={u.isBlocked ? { background: 'var(--red-soft)', color: 'var(--red)' } : u.isAdmin ? undefined : { background: 'var(--green-soft)', color: 'var(--green)' }}>
                {initials(u)}
              </span>
              <span className="grow">
                <span className="t" style={{ display: 'flex', alignItems: 'center', gap: 6, color: u.isBlocked ? 'var(--ink-2)' : undefined }}>
                  {[u.firstName, u.lastName].filter(Boolean).join(' ') || (u.username ? '@' + u.username : `ID ${u.id}`)}
                  {u.isAdmin && <span className="badge amber" style={{ fontSize: 10, padding: '2px 6px' }}>ADMIN</span>}
                </span>
                <span className="s" style={u.isBlocked ? { color: 'var(--red)' } : undefined}>
                  {u.isBlocked
                    ? `Bloklangan${u.blockReason ? ' · ' + u.blockReason : ''}`
                    : `${u.phone ?? 'raqam yo‘q'} · ${u.subscriptions} obuna · ${ago(u.lastSeenAt)}`}
                </span>
              </span>
              <span className="icon-btn sm" aria-hidden="true"><I.dots size={16} /></span>
            </button>
          ))}
        </div>
      )}

      <Sheet open={!!sel} onClose={() => setSel(null)}>
        {sel && (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span className="avatar">{initials(sel)}</span>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <b>{[sel.firstName, sel.lastName].filter(Boolean).join(' ') || `ID ${sel.id}`}</b>
                <span style={{ fontSize: 13, color: 'var(--muted)' }}>
                  {sel.username ? '@' + sel.username + ' · ' : ''}{sel.phone ?? 'raqam yo‘q'} · ID {sel.id}
                </span>
              </div>
            </div>
            <span style={{ fontSize: 13, color: 'var(--muted)' }}>
              Ro‘yxatdan o‘tgan: {new Date(sel.createdAt).toLocaleDateString('ru-RU')} · oxirgi faollik: {ago(sel.lastSeenAt)}
            </span>
            {sel.username && (
              <button className="btn soft" onClick={() => openTelegram(sel.username!)}><I.send size={18} />Xabar yozish</button>
            )}
            {!sel.isAdmin &&
              (sel.isBlocked ? (
                <button className="btn ghost" onClick={() => setBlocked(sel, false)}>Blokdan chiqarish</button>
              ) : (
                <button className="btn danger" onClick={() => setBlocked(sel, true)}>Bloklash</button>
              ))}
            {sel.isAdmin && <span style={{ fontSize: 12, color: 'var(--muted)' }}>Adminlar server .env dagi ADMIN_IDS orqali belgilanadi.</span>}
          </>
        )}
      </Sheet>
      <AdminNav />
    </div>
  );
}
