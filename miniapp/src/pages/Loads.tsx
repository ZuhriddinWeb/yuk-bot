import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, qs } from '../api';
import { I } from '../components/Icons';
import { LoadCard } from '../components/LoadCard';
import { DriverNav, Empty, ErrorBox, Header, Sheet, Skeleton, useFetch } from '../components/ui';
import { useStore } from '../store';
import { haptic } from '../tg';
import type { Country, Load } from '../types';

export default function Loads() {
  const [params, setParams] = useSearchParams();
  const { lastRegion, savedIds, toggleSave, dicts } = useStore();
  const TRUCKS = dicts.truck.map((t) => t.name);
  const regionId = Number(params.get('regionId')) || (params.get('countryId') ? null : lastRegion?.id ?? null);
  const countryId = Number(params.get('countryId')) || null;
  const toCountryId = Number(params.get('toCountryId')) || null;
  const truckType = params.get('truckType') || null;
  const [sheet, setSheet] = useState(false);

  const regions = useFetch(() => api.get<Country[]>('/regions'));
  const loads = useFetch(
    () => (regionId || countryId ? api.get<Load[]>('/loads' + qs({ regionId, countryId, toCountryId, truckType })) : Promise.resolve([] as Load[])),
    [regionId, countryId, toCountryId, truckType],
  );

  const place = useMemo(() => {
    for (const c of regions.data ?? []) {
      if (countryId && c.id === countryId) return { title: c.name, sub: 'Barcha viloyatlar' };
      const r = c.regions.find((x) => x.id === regionId);
      if (r) return { title: r.name, sub: c.name };
    }
    return lastRegion ? { title: lastRegion.name, sub: lastRegion.country } : null;
  }, [regions.data, regionId, countryId, lastRegion]);

  const set = (k: string, v: string | number | null) => {
    haptic.select();
    const p = new URLSearchParams(params);
    if (regionId) p.set('regionId', String(regionId));
    if (v === null || v === '') p.delete(k);
    else p.set(k, String(v));
    setParams(p, { replace: true });
  };

  if (!regionId && !countryId) {
    return (
      <div className="page">
        <Header title="Yuklar" />
        <Empty icon={<I.pin size={24} color="var(--muted)" />}>
          Avval hududni tanlang — shu yerdan chiqadigan yuklar ko‘rinadi.
        </Empty>
        <Link to="/" className="btn">Hududni tanlash</Link>
        <DriverNav />
      </div>
    );
  }

  const toCountryName = regions.data?.find((c) => c.id === toCountryId)?.name;
  const list = loads.data ?? [];

  return (
    <div className="page">
      <Header
        back="/"
        sub={place?.sub}
        title={place?.title ?? 'Yuklar'}
        right={loads.data && <span className="badge blue" style={{ fontSize: 13, padding: '6px 12px' }}>{list.length} ta yuk</span>}
      />

      <div className="chips">
        <button className="chip dark" onClick={() => setSheet(true)}>
          <I.filter size={15} /> Filtr
        </button>
        <button className={'chip' + (toCountryId ? ' on' : '')} onClick={() => setSheet(true)}>
          Qayerga: {toCountryName ?? 'barchasi'}
        </button>
        {TRUCKS.slice(0, 3).map((t) => (
          <button key={t} className={'chip' + (truckType === t ? ' on' : '')} onClick={() => set('truckType', truckType === t ? null : t)}>
            {t}
          </button>
        ))}
      </div>

      {loads.error && <ErrorBox msg={loads.error} retry={loads.reload} />}
      {loads.loading && !loads.data && <Skeleton h={230} n={2} />}

      {list.map((l) => (
        <LoadCard key={l.id} load={l} saved={savedIds.has(l.id)} onToggleSave={() => toggleSave(l.id)} />
      ))}

      {loads.data && list.length === 0 && (
        <Empty icon={<I.box size={24} color="var(--muted)" />}>
          Hozircha bu yerdan faol yuk yo‘q.
          <br />
          Obuna bo‘ling — yangi yuk chiqishi bilan xabar beramiz.
        </Empty>
      )}

      {regionId && (
        <div className="banner">
          <I.bell size={22} color="var(--accent-ink)" />
          <p>{place?.title ?? 'Bu hudud'}dan yangi yuk chiqsa, botga darhol xabar keladi</p>
          <Link to={`/subscriptions?fromRegionId=${regionId}`} className="btn md" style={{ height: 36, fontSize: 13, padding: '0 14px' }}>
            Obuna
          </Link>
        </div>
      )}

      <Sheet open={sheet} onClose={() => setSheet(false)}>
        <h2 style={{ fontSize: 18 }}>Filtr</h2>
        <span className="label-sm">QAYERGA</span>
        <div className="chips" style={{ flexWrap: 'wrap', margin: 0, padding: 0 }}>
          <button className={'chip' + (!toCountryId ? ' on' : '')} onClick={() => set('toCountryId', null)}>Barchasi</button>
          {(regions.data ?? []).map((c) => (
            <button key={c.id} className={'chip' + (toCountryId === c.id ? ' on' : '')} onClick={() => set('toCountryId', c.id)}>
              {c.name}
            </button>
          ))}
        </div>
        <span className="label-sm">MASHINA TURI</span>
        <div className="chips" style={{ flexWrap: 'wrap', margin: 0, padding: 0 }}>
          <button className={'chip' + (!truckType ? ' on' : '')} onClick={() => set('truckType', null)}>Har qanday</button>
          {TRUCKS.map((t) => (
            <button key={t} className={'chip' + (truckType === t ? ' on' : '')} onClick={() => set('truckType', t)}>{t}</button>
          ))}
        </div>
        <button className="btn" onClick={() => setSheet(false)}>Ko‘rsatish</button>
      </Sheet>

      <DriverNav />
    </div>
  );
}
