import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../../api';
import { I } from '../../components/Icons';
import { ErrorBox, Header, Toggle, useFetch } from '../../components/ui';
import { todayISO } from '../../format';
import { alertMsg, haptic, useBackButton } from '../../tg';
import { useStore } from '../../store';
import type { Country, Dicts, Load } from '../../types';

type Form = {
  fromCountryId: number | '';
  fromRegionId: number | '';
  toCountryId: number | '';
  toRegionId: number | '';
  title: string;
  weightT: string;
  volumeM3: string;
  price: string;
  currency: string;
  priceNegotiable: boolean;
  paymentType: string;
  truckType: string;
  loadDate: string;
  expiresDate: string;
  note: string;
  contactPhone: string;
  contactTg: string;
  postToChannel: boolean;
};

const empty = (d: Dicts): Form => ({
  fromCountryId: '', fromRegionId: '', toCountryId: '', toRegionId: '',
  title: '', weightT: '', volumeM3: '', price: '', currency: d.currency[0]?.code ?? 'USD', priceNegotiable: false,
  paymentType: '', truckType: d.truck[0]?.name ?? '', loadDate: todayISO(), expiresDate: todayISO(d.settings.defaultExpireDays), note: '',
  contactPhone: '', contactTg: '', postToChannel: d.settings.channelPostDefault,
});

function fromLoad(l: Load, copy: boolean, expireDays: number): Form {
  return {
    fromCountryId: l.from.countryId, fromRegionId: l.from.regionId,
    toCountryId: l.to.countryId, toRegionId: l.to.regionId ?? '',
    title: l.title, weightT: String(l.weightT), volumeM3: l.volumeM3 ? String(l.volumeM3) : '',
    price: l.price != null ? String(l.price) : '', currency: l.currency, priceNegotiable: l.priceNegotiable,
    paymentType: l.paymentType ?? '', truckType: l.truckType ?? '',
    // Nusxada sanalar yangilanadi
    loadDate: copy ? todayISO() : l.loadDate, expiresDate: copy ? todayISO(expireDays) : l.expiresDate,
    note: l.note ?? '', contactPhone: l.contactPhone ?? '', contactTg: l.contactTg ?? '',
    postToChannel: copy,
  };
}

const num = (s: string) => (s.trim() === '' ? null : Number(s.replace(',', '.').replace(/\s/g, '')));

export default function LoadForm() {
  useBackButton('/admin/loads');
  const nav = useNavigate();
  const { id } = useParams();
  const [params] = useSearchParams();
  const copyId = params.get('copy');
  const editId = id ? Number(id) : null;

  const { dicts } = useStore();
  const regions = useFetch(() => api.get<Country[]>('/admin/regions'));
  const [f, setF] = useState<Form>(() => empty(dicts));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const src = editId ?? (copyId ? Number(copyId) : null);
    if (!src) return;
    api.get<Load>(`/admin/loads/${src}`).then((l) => setF(fromLoad(l, !editId, dicts.settings.defaultExpireDays))).catch((e: Error) => setErr(e.message));
  }, [editId, copyId]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));
  const countries = regions.data ?? [];
  const fromRegions = useMemo(() => countries.find((c) => c.id === f.fromCountryId)?.regions ?? [], [countries, f.fromCountryId]);
  const toRegions = useMemo(() => countries.find((c) => c.id === f.toCountryId)?.regions ?? [], [countries, f.toCountryId]);

  const submit = async () => {
    setErr(null);
    if (!f.fromCountryId || !f.fromRegionId || !f.toCountryId) return setErr('Qayerdan va qayerga maydonlarini to‘ldiring');
    if (!f.title.trim()) return setErr('Yuk nomini kiriting');
    const weightT = num(f.weightT);
    if (!weightT || weightT <= 0) return setErr('Tonnani to‘g‘ri kiriting');
    const price = num(f.price);
    if (!f.priceNegotiable && (price == null || Number.isNaN(price))) return setErr('Narx kiriting yoki “Kelishiladi”ni yoqing');
    if (f.expiresDate < f.loadDate) return setErr('Tugash sanasi yuklash sanasidan oldin bo‘lmasin');

    const body = {
      fromCountryId: f.fromCountryId, fromRegionId: f.fromRegionId,
      toCountryId: f.toCountryId, toRegionId: f.toRegionId || null,
      title: f.title.trim(), weightT, volumeM3: num(f.volumeM3),
      price: f.priceNegotiable ? null : price, currency: f.currency, priceNegotiable: f.priceNegotiable,
      paymentType: f.paymentType || null, truckType: f.truckType || null,
      loadDate: f.loadDate, expiresDate: f.expiresDate, note: f.note.trim(),
      contactPhone: f.contactPhone.trim() || null, contactTg: f.contactTg.trim() || null,
      postToChannel: f.postToChannel,
    };

    setBusy(true);
    try {
      if (editId) await api.put(`/admin/loads/${editId}`, body);
      else await api.post('/admin/loads', body);
      haptic.ok();
      alertMsg(editId ? 'Saqlandi' : 'E’lon joylandi. Obunachilarga xabar yuborilmoqda.');
      nav('/admin/loads');
    } catch (e) {
      haptic.err();
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page no-nav" style={{ gap: 10 }}>
      <Header back="/admin/loads" title={editId ? `Yuk № ${editId}` : copyId ? 'Nusxadan yangi yuk' : 'Yangi yuk'} />
      {regions.error && <ErrorBox msg={regions.error} retry={regions.reload} />}

      <div className="card tight">
        <span className="label-sm"><span className="dot" style={{ background: 'none', border: '2px solid var(--accent)' }} />QAYERDAN</span>
        <div className="fields">
          <label className="field">Davlat
            <select value={f.fromCountryId} onChange={(e) => setF((x) => ({ ...x, fromCountryId: Number(e.target.value) || '', fromRegionId: '' }))}>
              <option value="">Tanlang</option>
              {countries.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="field">Viloyat / shahar
            <select value={f.fromRegionId} onChange={(e) => set('fromRegionId', Number(e.target.value) || '')} disabled={!f.fromCountryId}>
              <option value="">Tanlang</option>
              {fromRegions.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </label>
        </div>
        <span className="label-sm" style={{ paddingTop: 4 }}><span className="dot" style={{ background: 'var(--accent)' }} />QAYERGA</span>
        <div className="fields">
          <label className="field">Davlat
            <select value={f.toCountryId} onChange={(e) => setF((x) => ({ ...x, toCountryId: Number(e.target.value) || '', toRegionId: '' }))}>
              <option value="">Tanlang</option>
              {countries.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="field">Viloyat / shahar
            <select value={f.toRegionId} onChange={(e) => set('toRegionId', Number(e.target.value) || '')} disabled={!f.toCountryId}>
              <option value="">Istalgan shahar</option>
              {toRegions.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </label>
        </div>
      </div>

      <div className="card tight">
        <div className="fields">
          <label className="field">Yuk nomi<input value={f.title} onChange={(e) => set('title', e.target.value)} placeholder={dicts.cargo[0]?.name ?? 'Mosh'} /></label>
          <label className="field">Tonna<input inputMode="decimal" value={f.weightT} onChange={(e) => set('weightT', e.target.value)} placeholder="22" /></label>
          <label className="field">Narxi
            <input inputMode="decimal" value={f.priceNegotiable ? '' : f.price} onChange={(e) => set('price', e.target.value)} placeholder={f.priceNegotiable ? 'Kelishiladi' : '6500'} disabled={f.priceNegotiable} />
          </label>
          <label className="field">Valyuta
            <select value={f.currency} onChange={(e) => set('currency', e.target.value)}>
              {dicts.currency.map((c) => <option key={c.id} value={c.code ?? ''}>{c.name} {c.code}</option>)}
              {!dicts.currency.some((c) => c.code === f.currency) && <option value={f.currency}>{f.currency}</option>}
            </select>
          </label>
        </div>
        {dicts.cargo.length > 0 && (
          <div className="chips" style={{ margin: '-2px -12px 0', padding: '0 12px' }}>
            {dicts.cargo.map((c) => (
              <button key={c.id} type="button" className={'chip' + (f.title === c.name ? ' on' : '')} style={{ height: 30, fontSize: 12, padding: '0 10px' }} onClick={() => set('title', c.name)}>
                {c.name}
              </button>
            ))}
          </div>
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14 }}>
          <span style={{ flex: 1 }}>Narx kelishiladi</span>
          <Toggle on={f.priceNegotiable} onChange={(v) => set('priceNegotiable', v)} label="Narx kelishiladi" />
        </div>

        <span className="field">Mashina turi</span>
        <div className="chips" style={{ margin: '-4px -12px 0', padding: '0 12px' }}>
          {dicts.truck.map(({ id, name: t }) => (
            <button key={id} type="button" className={'chip' + (f.truckType === t ? ' on' : '')} style={{ height: 34, fontSize: 13 }} onClick={() => set('truckType', f.truckType === t ? '' : t)}>{t}</button>
          ))}
        </div>

        <div className="fields">
          <label className="field">Yuklanish sanasi<input type="date" value={f.loadDate} onChange={(e) => set('loadDate', e.target.value)} /></label>
          <label className="field">E’lon tugash sanasi<input type="date" value={f.expiresDate} min={f.loadDate} onChange={(e) => set('expiresDate', e.target.value)} /></label>
          <label className="field">To‘lov turi
            <select value={f.paymentType} onChange={(e) => set('paymentType', e.target.value)}>
              <option value="">Ko‘rsatilmagan</option>
              {dicts.payment.map((p) => <option key={p.id} value={p.name}>{p.name}</option>)}
              {f.paymentType && !dicts.payment.some((p) => p.name === f.paymentType) && <option value={f.paymentType}>{f.paymentType}</option>}
            </select>
          </label>
          <label className="field">Hajm (m³)<input inputMode="decimal" value={f.volumeM3} onChange={(e) => set('volumeM3', e.target.value)} placeholder="ixtiyoriy" /></label>
        </div>
        <label className="field">Qo‘shimcha izoh<textarea value={f.note} onChange={(e) => set('note', e.target.value)} placeholder="Tent kerak." /></label>
      </div>

      <div className="card tight">
        <span className="label-sm">ALOQA (bo‘sh qoldirilsa — standart raqam)</span>
        <div className="fields">
          <label className="field">Telefon<input inputMode="tel" value={f.contactPhone} onChange={(e) => set('contactPhone', e.target.value)} placeholder={dicts.settings.contactPhone || '+998...'} /></label>
          <label className="field">Telegram<input value={f.contactTg} onChange={(e) => set('contactTg', e.target.value)} placeholder={dicts.settings.contactTg ? '@' + dicts.settings.contactTg : '@username'} /></label>
        </div>
      </div>

      {!editId && (
        <div className="card tight" style={{ flexDirection: 'row', alignItems: 'center' }}>
          <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 1 }}>
            <span style={{ fontSize: 14, fontWeight: 600 }}>Telegram kanalga ham joylash</span>
            <span style={{ fontSize: 12, color: 'var(--muted)' }}>Post + “Mini app’da ochish” tugmasi</span>
          </span>
          <Toggle on={f.postToChannel} onChange={(v) => set('postToChannel', v)} label="Kanalga joylash" />
        </div>
      )}

      {err && <div className="error">{err}</div>}

      <div className="bottom-bar" style={{ flexDirection: 'row' }}>
        <button className="btn ghost" style={{ flex: 1 }} onClick={() => nav('/admin/loads')}>Bekor qilish</button>
        <button className="btn" style={{ flex: 2 }} onClick={submit} disabled={busy}>
          {busy ? 'Saqlanmoqda…' : editId ? <><I.edit size={18} />Saqlash</> : 'E’lonni joylash'}
        </button>
      </div>
    </div>
  );
}
