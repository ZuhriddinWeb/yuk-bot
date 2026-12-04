import { Link } from 'react-router-dom';
import type { Load } from '../types';
import { day, price, remaining } from '../format';
import { I } from './Icons';

export function LoadCard({ load, saved, onToggleSave }: { load: Load; saved?: boolean; onToggleSave?: () => void }) {
  const r = remaining(load);
  return (
    <Link to={`/load/${load.id}`} className="card" style={{ gap: 14, opacity: r.tone === 'gray' ? 0.72 : 1 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span className={`badge ${r.tone}`}>{r.text}</span>
        {onToggleSave && (
          <button
            className="icon-btn sm"
            style={{ background: 'transparent' }}
            aria-label={saved ? 'Saqlanganlardan olib tashlash' : 'Saqlash'}
            onClick={(e) => {
              e.preventDefault();
              onToggleSave();
            }}
          >
            <I.bookmark color={saved ? 'var(--accent)' : '#9aa3b2'} fill={saved ? 'var(--accent)' : 'none'} />
          </button>
        )}
      </div>

      <div className="route">
        <div className="rail"><i /><b /><i /></div>
        <div className="pts">
          <div className="pt"><b>{load.from.region}</b><span>{load.from.country}</span></div>
          <div className="pt"><b>{load.to.region ?? load.to.country}</b><span>{load.to.region ? load.to.country : 'istalgan shahar'}</span></div>
        </div>
        <div className="price">
          <b>{price(load)}</b>
          {load.paymentType && <span>{load.paymentType.toLowerCase()}</span>}
        </div>
      </div>

      <div className="facts">
        <div className="fact"><span>Yuk</span><b>{load.title}</b></div>
        <div className="fact"><span>Og‘irlik</span><b>{load.weightT} t</b></div>
        <div className="fact"><span>Mashina</span><b>{load.truckType ?? '—'}</b></div>
      </div>

      <div className="meta">
        <I.calendar size={15} color="var(--muted)" />
        Yuklash: {day(load.loadDate)}
      </div>
    </Link>
  );
}
