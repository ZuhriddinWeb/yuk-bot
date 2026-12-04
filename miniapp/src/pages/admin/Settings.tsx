import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api';
import { I } from '../../components/Icons';
import { AdminNav, Header, Toggle } from '../../components/ui';
import { useStore } from '../../store';
import { alertMsg, haptic } from '../../tg';
import { DICT_TITLES, type DictKind, type Settings as S } from '../../types';

const ICONS: Record<DictKind, JSX.Element> = {
  truck: <I.truck size={18} />,
  cargo: <I.box size={18} />,
  payment: <I.note size={18} />,
  currency: <I.globe size={18} />,
};

/** Sozlamalar markazi: spravochniklar ro'yxati + umumiy sozlamalar */
export default function Settings() {
  const { dicts, reloadDicts } = useStore();
  const [s, setS] = useState<S>(dicts.settings);
  const [busy, setBusy] = useState(false);

  useEffect(() => setS(dicts.settings), [dicts.settings]);
  const dirty = JSON.stringify(s) !== JSON.stringify(dicts.settings);

  const save = async () => {
    setBusy(true);
    try {
      await api.put('/admin/settings', s);
      await reloadDicts();
      haptic.ok();
    } catch (e) {
      alertMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page">
      <Header title="Sozlamalar" sub="Spravochniklar va umumiy parametrlar" />

      <div className="section-title"><h2>Spravochniklar</h2></div>
      <div className="list">
        <Link to="/admin/regions" className="row">
          <span className="avatar" style={{ borderRadius: 12, width: 40, height: 40 }}><I.pin size={18} /></span>
          <span className="grow"><span className="t">Davlat va viloyatlar</span><span className="s">Haydovchi tanlaydigan hududlar</span></span>
          <I.chevron size={16} color="#9aa3b2" />
        </Link>
        {(Object.keys(DICT_TITLES) as DictKind[]).map((k) => (
          <Link key={k} to={`/admin/dict/${k}`} className="row">
            <span className="avatar" style={{ borderRadius: 12, width: 40, height: 40 }}>{ICONS[k]}</span>
            <span className="grow">
              <span className="t">{DICT_TITLES[k].title}</span>
              <span className="s">{dicts[k].map((x) => (k === 'currency' ? x.code : x.name)).slice(0, 4).join(', ') || DICT_TITLES[k].hint}{dicts[k].length > 4 ? '…' : ''}</span>
            </span>
            <span className="badge gray">{dicts[k].length}</span>
            <I.chevron size={16} color="#9aa3b2" />
          </Link>
        ))}
      </div>

      <div className="section-title"><h2>Umumiy</h2></div>
      <div className="card" style={{ padding: 14, gap: 12 }}>
        <span className="label-sm">STANDART ALOQA (yukda alohida ko‘rsatilmasa)</span>
        <div className="fields">
          <label className="field">Telefon
            <input inputMode="tel" value={s.contactPhone} onChange={(e) => setS({ ...s, contactPhone: e.target.value })} placeholder="+998..." />
          </label>
          <label className="field">Telegram
            <input value={s.contactTg ? '@' + s.contactTg.replace(/^@/, '') : ''} onChange={(e) => setS({ ...s, contactTg: e.target.value.replace(/^@/, '') })} placeholder="@username" />
          </label>
        </div>

        <span className="label-sm">E’LON MUDDATI (standart, kun)</span>
        <div className="chips" style={{ margin: '0 -14px', padding: '0 14px' }}>
          {[0, 1, 2, 3, 5, 7, 14].map((n) => (
            <button key={n} className={'chip' + (s.defaultExpireDays === n ? ' on' : '')} onClick={() => setS({ ...s, defaultExpireDays: n })}>
              {n === 0 ? 'Shu kuni' : `${n} kun`}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={{ fontSize: 14, fontWeight: 600 }}>Kanalga avto-post</span>
            <span style={{ fontSize: 12, color: 'var(--muted)' }}>Yangi yuk qo‘shishda standart holatda yoqilgan bo‘ladi</span>
          </span>
          <Toggle on={s.channelPostDefault} onChange={(v) => setS({ ...s, channelPostDefault: v })} label="Kanalga avto-post" />
        </div>

        <button className="btn" onClick={save} disabled={!dirty || busy}>{busy ? 'Saqlanmoqda…' : dirty ? 'Saqlash' : 'Saqlangan'}</button>
      </div>
      <AdminNav />
    </div>
  );
}
