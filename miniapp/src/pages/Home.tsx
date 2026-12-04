import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { I } from '../components/Icons';
import { DriverNav, ErrorBox, Skeleton, useFetch } from '../components/ui';
import { useStore } from '../store';
import { haptic } from '../tg';
import type { Country } from '../types';

export default function Home() {
  const nav = useNavigate();
  const { me, setLastRegion } = useStore();
  const { data, error, loading, reload } = useFetch(() => api.get<Country[]>('/regions'));
  const [countryId, setCountryId] = useState<number | null>(null);
  const [q, setQ] = useState('');

  const countries = data ?? [];
  const selected = countries.find((c) => c.id === countryId) ?? countries.find((c) => c.total > 0) ?? countries[0];

  // Qidiruv barcha davlatlar bo'yicha ishlaydi
  const regions = useMemo(() => {
    if (!q.trim()) return selected ? selected.regions.map((r) => ({ ...r, country: selected.name })) : [];
    const s = q.trim().toLowerCase();
    return countries.flatMap((c) => c.regions.filter((r) => r.name.toLowerCase().includes(s)).map((r) => ({ ...r, country: c.name })));
  }, [q, selected, countries]);

  const open = (r: { id: number; name: string; country: string }) => {
    haptic.tap();
    setLastRegion(r);
    nav(`/loads?regionId=${r.id}`);
  };

  return (
    <div className="page">
      <div className="header">
        <div className="titles">
          <span className="sub">{me?.firstName ? `Salom, ${me.firstName}` : 'Xush kelibsiz'}</span>
          <h1 style={{ fontSize: 24 }}>Qayerdan yuk olasiz?</h1>
        </div>
        {me?.isAdmin && (
          <Link to="/admin" className="icon-btn" aria-label="Admin panel">
            <I.shield />
          </Link>
        )}
        <Link to="/subscriptions" className="icon-btn" aria-label="Obunalar">
          <I.bell />
        </Link>
      </div>

      <label className="search">
        <I.search size={18} />
        <input placeholder="Viloyat yoki shahar qidirish" aria-label="Viloyat yoki shahar qidirish" value={q} onChange={(e) => setQ(e.target.value)} />
      </label>

      {error && <ErrorBox msg={error} retry={reload} />}
      {loading && !data && <Skeleton h={56} n={5} />}

      {!q && countries.length > 0 && (
        <div className="chips">
          {countries.map((c) => (
            <button
              key={c.id}
              className={'chip' + (c.id === selected?.id ? ' on' : '')}
              onClick={() => {
                haptic.select();
                setCountryId(c.id);
              }}
            >
              {c.name}
              <span className="count">{c.total}</span>
            </button>
          ))}
        </div>
      )}

      {!q && selected && (
        <div className="card dark" style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <div style={{ width: 44, height: 44, borderRadius: 12, background: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <I.truck size={22} color="#fff" />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: 1 }}>
            <span style={{ fontSize: 13, color: 'var(--dark-muted)' }}>{selected.name} bo‘ylab</span>
            <span style={{ fontSize: 18, fontWeight: 700 }}>{selected.total} ta faol yuk</span>
          </div>
          {selected.total > 0 && (
            <button className="btn sm" style={{ background: 'rgba(255,255,255,0.12)' }} onClick={() => nav(`/loads?countryId=${selected.id}`)}>
              Hammasi
            </button>
          )}
        </div>
      )}

      {regions.length > 0 && (
        <>
          <div className="section-title">
            <h2>{q ? 'Qidiruv natijasi' : 'Viloyatni tanlang'}</h2>
            <span>yuk soni bo‘yicha</span>
          </div>
          <div className="list">
            {regions.map((r) => (
              <button key={r.id} className={'row' + (r.count ? '' : ' dim')} onClick={() => open({ id: r.id, name: r.name, country: r.country })}>
                <span className={'dot' + (r.count ? ' on' : '')} />
                <span className="grow">
                  <span className="t">{r.name}</span>
                  {q && <span className="s">{r.country}</span>}
                </span>
                <span className={r.count ? 'badge blue' : 'badge'} style={r.count ? undefined : { color: '#6b7483' }}>
                  {r.count ? `${r.count} ta yuk` : 'yuk yo‘q'}
                </span>
                <I.chevron size={16} color="#9aa3b2" />
              </button>
            ))}
          </div>
        </>
      )}
      {q && regions.length === 0 && <div className="empty">“{q}” bo‘yicha hudud topilmadi</div>}

      <DriverNav />
    </div>
  );
}
