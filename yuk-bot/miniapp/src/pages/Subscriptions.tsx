import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { I } from '../components/Icons';
import { DriverNav, Empty, ErrorBox, Header, Toggle, useFetch } from '../components/ui';
import { alertMsg, confirm, haptic } from '../tg';
import type { Country, Subscription } from '../types';
import { useStore } from '../store';

export default function Subscriptions() {
  const [params] = useSearchParams();
  const TRUCKS = useStore().dicts.truck.map((t) => t.name);
  const regions = useFetch(() => api.get<Country[]>('/regions'));
  const subs = useFetch(() => api.get<Subscription[]>('/subscriptions'));

  const [fromRegionId, setFrom] = useState<number | ''>(Number(params.get('fromRegionId')) || '');
  const [toCountryId, setTo] = useState<number | ''>('');
  const [truckType, setTruck] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const p = Number(params.get('fromRegionId'));
    if (p) setFrom(p);
  }, [params]);

  const add = async () => {
    if (!fromRegionId) return alertMsg('Qayerdan chiqishini tanlang');
    setBusy(true);
    try {
      await api.post('/subscriptions', { fromRegionId, toCountryId: toCountryId || null, truckType });
      haptic.ok();
      setTo('');
      setTruck(null);
      await subs.reload();
    } catch (e) {
      haptic.err();
      alertMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (s: Subscription, v: boolean) => {
    subs.setData((list) => list?.map((x) => (x.id === s.id ? { ...x, isActive: v } : x)) ?? null);
    await api.patch(`/subscriptions/${s.id}`, { isActive: v }).catch(() => subs.reload());
  };

  const remove = async (s: Subscription) => {
    if (!(await confirm('Obunani o‘chirasizmi?'))) return;
    await api.del(`/subscriptions/${s.id}`);
    subs.reload();
  };

  return (
    <div className="page">
      <Header title="Obunalar" sub="Mos yuk joylanishi bilan bot sizga darhol xabar yuboradi" />

      <div className="card" style={{ padding: 14, gap: 10 }}>
        <span style={{ fontSize: 14, fontWeight: 600 }}>Yangi obuna</span>
        <div className="fields">
          <label className="field">
            Qayerdan
            <select value={fromRegionId} onChange={(e) => setFrom(Number(e.target.value) || '')}>
              <option value="">Tanlang</option>
              {(regions.data ?? []).map((c) => (
                <optgroup key={c.id} label={c.name}>
                  {c.regions.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </optgroup>
              ))}
            </select>
          </label>
          <label className="field">
            Qayerga
            <select value={toCountryId} onChange={(e) => setTo(Number(e.target.value) || '')}>
              <option value="">Istalgan joy</option>
              {(regions.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
        </div>
        <div className="chips" style={{ margin: '0 -14px', padding: '0 14px' }}>
          <button className={'chip' + (!truckType ? ' dark' : '')} onClick={() => setTruck(null)}>Har qanday</button>
          {TRUCKS.map((t) => (
            <button key={t} className={'chip' + (truckType === t ? ' dark' : '')} onClick={() => setTruck(t)}>{t}</button>
          ))}
        </div>
        <button className="btn" style={{ height: 48 }} onClick={add} disabled={busy}>
          <I.plus size={18} /> Obuna bo‘lish
        </button>
      </div>

      <div className="section-title">
        <h2>Mening obunalarim</h2>
        <span>{subs.data?.length ?? 0} ta</span>
      </div>
      {subs.error && <ErrorBox msg={subs.error} retry={subs.reload} />}
      {subs.data && subs.data.length === 0 && <Empty icon={<I.bell size={24} color="var(--muted)" />}>Hali obuna yo‘q</Empty>}
      {subs.data && subs.data.length > 0 && (
        <div className="list">
          {subs.data.map((s) => (
            <div key={s.id} className={'row' + (s.isActive ? '' : ' dim')} onContextMenu={(e) => { e.preventDefault(); void remove(s); }}>
              <div className="avatar" style={{ borderRadius: 12, width: 40, height: 40, ...(s.isActive ? {} : { background: 'var(--line)' }) }}>
                {s.isActive ? <I.bell size={18} /> : <I.bellOff size={18} color="#6b7483" />}
              </div>
              <div className="grow">
                <span className="t">{s.fromRegion} → {s.toCountry ?? 'istalgan joy'}</span>
                <span className="s">{s.truckType ?? 'Har qanday mashina'} · {s.isActive ? `hozir ${s.matching} ta mos yuk` : 'to‘xtatilgan'}</span>
              </div>
              <button className="icon-btn sm" aria-label="O‘chirish" onClick={() => remove(s)}><I.trash size={16} /></button>
              <Toggle on={s.isActive} onChange={(v) => toggle(s, v)} label={s.isActive ? 'Yoqilgan' : 'O‘chirilgan'} />
            </div>
          ))}
        </div>
      )}
      <DriverNav />
    </div>
  );
}
