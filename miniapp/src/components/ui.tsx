import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { I } from './Icons';
import { haptic, inTelegram } from '../tg';

/** Oddiy ma'lumot yuklash hook'i */
export function useFetch<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const load = useCallback(fn, deps);
  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    return load()
      .then(setData)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [load]);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { data, setData, error, loading, reload };
}

export function Header({ title, sub, back, right }: { title: ReactNode; sub?: ReactNode; back?: string | boolean; right?: ReactNode }) {
  const nav = useNavigate();
  // Telegram ichida tizim "Orqaga" tugmasi bor, brauzerda o'zimiznikini ko'rsatamiz
  const showBack = back && !inTelegram;
  return (
    <div className="header">
      {showBack && (
        <button className="icon-btn" aria-label="Orqaga" onClick={() => (typeof back === 'string' ? nav(back) : nav(-1))}>
          <I.back />
        </button>
      )}
      <div className="titles">
        {sub && <span className="sub">{sub}</span>}
        <h1>{title}</h1>
      </div>
      {right}
    </div>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      className={'toggle' + (on ? ' on' : '')}
      onClick={(e) => {
        e.stopPropagation();
        haptic.select();
        onChange(!on);
      }}
    />
  );
}

export function Seg<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="seg" style={{ ['--cols' as string]: options.length }}>
      {options.map((o) => (
        <button key={o.value} className={o.value === value ? 'on' : ''} onClick={() => { haptic.select(); onChange(o.value); }}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Skeleton({ h = 120, n = 2 }: { h?: number; n?: number }) {
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="skeleton" style={{ height: h }} />
      ))}
    </>
  );
}

export function ErrorBox({ msg, retry }: { msg: string; retry?: () => void }) {
  return (
    <div className="error" onClick={retry} role={retry ? 'button' : undefined}>
      {msg}
      {retry ? ' · qayta urinish' : ''}
    </div>
  );
}

export function Empty({ icon, children }: { icon?: ReactNode; children: ReactNode }) {
  return (
    <div className="empty">
      {icon}
      <span>{children}</span>
    </div>
  );
}

export function Sheet({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  if (!open) return null;
  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="grab" />
        {children}
      </div>
    </div>
  );
}

export function DriverNav() {
  const cls = ({ isActive }: { isActive: boolean }) => (isActive ? 'active' : '');
  return (
    <nav className="nav">
      <NavLink to="/" end className={cls}><I.pin size={22} />Hududlar</NavLink>
      <NavLink to="/loads" className={cls}><I.box size={22} />Yuklar</NavLink>
      <NavLink to="/subscriptions" className={cls}><I.bell size={22} />Obunalar</NavLink>
      <NavLink to="/saved" className={cls}><I.bookmark size={22} />Saqlangan</NavLink>
    </nav>
  );
}

export function AdminNav() {
  const cls = ({ isActive }: { isActive: boolean }) => (isActive ? 'active' : '');
  return (
    <nav className="nav">
      <NavLink to="/admin" end className={cls}><I.grid size={22} />Panel</NavLink>
      <NavLink to="/admin/loads" className={cls}><I.box size={22} />Yuklar</NavLink>
      <NavLink to="/admin/settings" className={({ isActive }) => (isActive || /#\/admin\/(dict|regions)/.test(window.location.hash) ? 'active' : '')}><I.globe size={22} />Sozlamalar</NavLink>
      <NavLink to="/admin/users" className={cls}><I.users size={22} />Foydalanuvchilar</NavLink>
    </nav>
  );
}
