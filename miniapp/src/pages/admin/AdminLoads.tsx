import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, qs } from '../../api';
import { I } from '../../components/Icons';
import { AdminNav, Empty, ErrorBox, Header, Seg, Sheet, Skeleton, useFetch } from '../../components/ui';
import { dayShort, price, todayISO } from '../../format';
import { alertMsg, confirm, haptic } from '../../tg';
import type { Country, Load } from '../../types';

type Tab = 'active' | 'expiring' | 'archived';

export default function AdminLoads() {
  const nav = useNavigate();
  const [tab, setTab] = useState<Tab>('active');
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [countryId, setCountryId] = useState<number | null>(null);
  const [extend, setExtend] = useState<Load | null>(null);
  const [extendDate, setExtendDate] = useState(todayISO(2));

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 300);
    return () => clearTimeout(t);
  }, [q]);

  const countries = useFetch(() => api.get<Country[]>('/regions'));
  const loads = useFetch(() => api.get<Load[]>('/admin/loads' + qs({ status: tab, q: debounced, countryId })), [tab, debounced, countryId]);

  const act = async (fn: () => Promise<unknown>, msg?: string) => {
    if (msg && !(await confirm(msg))) return;
    try {
      await fn();
      haptic.ok();
      loads.reload();
    } catch (e) {
      haptic.err();
      alertMsg((e as Error).message);
    }
  };

  const doExtend = () =>
    act(async () => {
      await api.post(`/admin/loads/${extend!.id}/extend`, { expiresDate: extendDate });
      setExtend(null);
    });

  return (
    <div className="page">
      <Header
        title="Yuklar"
        right={<Link to="/admin/new" className="icon-btn primary" aria-label="Yuk qo‘shish"><I.plus /></Link>}
      />
      <label className="search">
        <I.search size={18} />
        <input placeholder="Shahar, yuk nomi yoki № bo‘yicha" aria-label="Yuklarni qidirish" value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      <Seg
        value={tab}
        onChange={setTab}
        options={[
          { value: 'active', label: 'Faol' },
          { value: 'expiring', label: 'Bugun tugaydi' },
          { value: 'archived', label: 'Arxiv' },
        ]}
      />
      <div className="chips">
        <button className={'chip' + (!countryId ? ' dark' : '')} onClick={() => setCountryId(null)}>Barcha davlatlar</button>
        {(countries.data ?? []).map((c) => (
          <button key={c.id} className={'chip' + (countryId === c.id ? ' dark' : '')} onClick={() => setCountryId(c.id)}>
            {c.name} {c.total > 0 && <span className="count">{c.total}</span>}
          </button>
        ))}
      </div>

      {loads.error && <ErrorBox msg={loads.error} retry={loads.reload} />}
      {loads.loading && !loads.data && <Skeleton h={180} n={2} />}
      {loads.data?.length === 0 && <Empty icon={<I.box size={24} color="var(--muted)" />}>Bu bo‘limda yuk yo‘q</Empty>}

      {loads.data?.map((l) => {
        const isActive = l.status === 'active' && l.expiresAt > Date.now();
        const statusBadge =
          l.status === 'closed' ? <span className="badge gray">Yopilgan</span>
          : !isActive ? <span className="badge gray">Arxiv</span>
          : tab === 'expiring' ? <span className="badge amber">Bugun tugaydi</span>
          : <span className="badge green">Faol</span>;
        return (
          <div key={l.id} className="card" style={{ padding: 14, gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 12, color: 'var(--muted)' }}>№ {l.id} · {new Date(l.createdAt).toLocaleDateString('ru-RU')} joylandi</span>
              {statusBadge}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
              <span style={{ fontSize: 16, fontWeight: 600 }}>{l.from.region} → {l.to.region ?? l.to.country}</span>
              <span style={{ fontSize: 16, fontWeight: 700, whiteSpace: 'nowrap' }}>{price(l)}</span>
            </div>
            <span style={{ fontSize: 13, color: 'var(--ink-2)' }}>
              {l.title} · {l.weightT} t{l.truckType ? ` · ${l.truckType}` : ''} · {dayShort(l.expiresDate)} gacha
            </span>
            <div style={{ display: 'flex', gap: 16, fontSize: 12, color: 'var(--muted)', paddingTop: 8, borderTop: '1px solid var(--line)' }}>
              <span>Ko‘rildi: <b style={{ color: 'var(--ink)' }}>{l.stats.views}</b></span>
              <span>Qo‘ng‘iroq: <b style={{ color: 'var(--ink)' }}>{l.stats.calls}</b></span>
              <span>Telegram: <b style={{ color: 'var(--ink)' }}>{l.stats.tg}</b></span>
            </div>
            {isActive && tab !== 'expiring' && (
              <div className="btn-grid" style={{ ['--cols' as string]: 4, gap: 6 }}>
                <button className="btn sm ghost" onClick={() => nav(`/admin/edit/${l.id}`)}>Tahrir</button>
                <button className="btn sm ghost" onClick={() => nav(`/admin/new?copy=${l.id}`)}>Nusxa</button>
                <button className="btn sm ghost" onClick={() => act(() => api.post(`/admin/loads/${l.id}/close`), 'Yuk olindi deb yopilsinmi?')}>Yopish</button>
                <button className="btn sm danger" onClick={() => act(() => api.del(`/admin/loads/${l.id}`), 'Yuk butunlay o‘chirilsinmi?')}>O‘chirish</button>
              </div>
            )}
            {isActive && tab === 'expiring' && (
              <div className="btn-grid" style={{ gap: 6 }}>
                <button className="btn sm soft" onClick={() => { setExtendDate(todayISO(2)); setExtend(l); }}>Muddatni uzaytirish</button>
                <button className="btn sm ghost" onClick={() => act(() => api.post(`/admin/loads/${l.id}/archive`), 'Hozir arxivlansinmi?')}>Hozir arxivlash</button>
              </div>
            )}
            {!isActive && (
              <div className="btn-grid" style={{ ['--cols' as string]: 3, gap: 6 }}>
                <button className="btn sm soft" onClick={() => { setExtendDate(todayISO(2)); setExtend(l); }}>Qayta faollash</button>
                <button className="btn sm ghost" onClick={() => nav(`/admin/new?copy=${l.id}`)}>Nusxa</button>
                <button className="btn sm danger" onClick={() => act(() => api.del(`/admin/loads/${l.id}`), 'Yuk butunlay o‘chirilsinmi?')}>O‘chirish</button>
              </div>
            )}
          </div>
        );
      })}

      <Sheet open={!!extend} onClose={() => setExtend(null)}>
        <h2 style={{ fontSize: 18 }}>Yangi tugash sanasi</h2>
        <label className="field">
          E’lon shu kun oxirigacha faol bo‘ladi
          <input type="date" value={extendDate} min={todayISO()} onChange={(e) => setExtendDate(e.target.value)} />
        </label>
        <button className="btn" onClick={doExtend}>Saqlash</button>
      </Sheet>

      <AdminNav />
    </div>
  );
}
