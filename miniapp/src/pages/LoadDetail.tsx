import { useParams } from 'react-router-dom';
import { api } from '../api';
import { I } from '../components/Icons';
import { ErrorBox, Header, Skeleton, useFetch } from '../components/ui';
import { day, price, remaining } from '../format';
import { useStore } from '../store';
import { alertMsg, haptic, inTelegram, openTelegram, useBackButton } from '../tg';
import type { Load } from '../types';

export default function LoadDetail() {
  useBackButton();
  const { id } = useParams();
  const { savedIds, toggleSave } = useStore();
  const { data: l, error, reload } = useFetch(() => api.get<Load & { isActive: boolean }>(`/loads/${id}`), [id]);

  if (error) return <div className="page no-nav"><Header back title="Yuk tafsiloti" /><ErrorBox msg={error} retry={reload} /></div>;
  if (!l) return <div className="page no-nav"><Skeleton h={220} n={1} /><Skeleton h={64} n={3} /></div>;

  const r = remaining(l);
  const saved = savedIds.has(l.id);

  const call = async () => {
    haptic.tap();
    if (!inTelegram) {
      window.location.href = `tel:${l.contactPhone}`;
      void api.post(`/loads/${l.id}/contact`, { type: 'call' }).catch(() => {});
      return;
    }
    try {
      await api.post(`/loads/${l.id}/contact`, { type: 'call' });
      haptic.ok();
      alertMsg(`Raqam bot chatiga yuborildi:\n${l.contactPhone}\n\nChatdagi kontaktni bosib qo‘ng‘iroq qiling.`);
    } catch (e) {
      alertMsg((e as Error).message);
    }
  };

  const writeTg = () => {
    if (!l.contactTg) return;
    haptic.tap();
    void api.post(`/loads/${l.id}/contact`, { type: 'tg' }).catch(() => {});
    openTelegram(l.contactTg);
  };

  return (
    <div className="page no-nav">
      <Header
        back
        title="Yuk tafsiloti"
        right={
          <button className="icon-btn" aria-label={saved ? 'Saqlanganlardan olib tashlash' : 'Saqlash'} onClick={() => toggleSave(l.id)}>
            <I.bookmark color={saved ? 'var(--accent)' : 'currentColor'} fill={saved ? 'var(--accent)' : 'none'} />
          </button>
        }
      />

      <div className="card dark" style={{ padding: 20, gap: 18, borderRadius: 22 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="badge" style={r.tone === 'gray' ? { background: 'rgba(255,255,255,0.12)', color: '#d5dce8' } : { background: 'rgba(31,163,91,0.2)', color: '#7be0a6' }}>
            {r.text}
          </span>
          <span style={{ fontSize: 12, color: 'var(--dark-muted)' }}>№ {l.id}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: 1, minWidth: 0 }}>
            <span style={{ fontSize: 12, color: 'var(--dark-muted)' }}>{l.from.country}</span>
            <span style={{ fontSize: 22, fontWeight: 700 }}>{l.from.region}</span>
          </div>
          <I.truck size={22} color="#7fa2ff" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: 1, minWidth: 0, alignItems: 'flex-end', textAlign: 'right' }}>
            <span style={{ fontSize: 12, color: 'var(--dark-muted)' }}>{l.to.region ? l.to.country : 'istalgan shahar'}</span>
            <span style={{ fontSize: 22, fontWeight: 700 }}>{l.to.region ?? l.to.country}</span>
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', paddingTop: 14, borderTop: '1px solid rgba(255,255,255,0.12)' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={{ fontSize: 12, color: 'var(--dark-muted)' }}>Yuk narxi</span>
            <span style={{ fontSize: 28, fontWeight: 700, letterSpacing: '-0.02em' }}>{price(l)}</span>
          </div>
          {l.paymentType && <span style={{ fontSize: 13, color: 'var(--dark-muted)' }}>To‘lov: {l.paymentType.toLowerCase()}</span>}
        </div>
      </div>

      <div className="facts two big">
        <div className="fact"><span>Yuk nomi</span><b>{l.title}</b></div>
        <div className="fact"><span>Og‘irligi</span><b>{l.weightT} tonna</b></div>
        <div className="fact"><span>Mashina turi</span><b>{l.truckType ?? '—'}</b></div>
        <div className="fact"><span>Hajm</span><b>{l.volumeM3 ? `${l.volumeM3} m³` : '—'}</b></div>
        <div className="fact"><span>Yuklanish sanasi</span><b>{day(l.loadDate)}</b></div>
        <div className="fact"><span>E’lon tugashi</span><b>{day(l.expiresDate)}</b></div>
      </div>

      {l.note && (
        <div className="card tight" style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
          <I.note size={18} color="var(--muted)" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={{ fontSize: 12, color: 'var(--muted)' }}>Izoh</span>
            <span style={{ fontSize: 15, whiteSpace: 'pre-line' }}>{l.note}</span>
          </div>
        </div>
      )}

      <div className="bottom-bar">
        {l.isActive ? (
          <>
            <span className="hint">Yuk egasi bilan bog‘laning</span>
            <div className="btn-grid">
              <button className="btn soft" onClick={call}><I.phone size={19} />Qo‘ng‘iroq</button>
              <button className="btn" onClick={writeTg} disabled={!l.contactTg}><I.send size={19} />Telegram</button>
            </div>
            <span className="hint">{l.contactPhone}{l.contactTg ? ` · @${l.contactTg}` : ''}</span>
          </>
        ) : (
          <span className="hint" style={{ padding: '10px 0' }}>Bu e’lon yopilgan — bog‘lanib bo‘lmaydi</span>
        )}
      </div>
    </div>
  );
}
