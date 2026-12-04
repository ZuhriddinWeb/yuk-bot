import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../../api';
import { I } from '../../components/Icons';
import { AdminNav, ErrorBox, Seg, Skeleton, useFetch } from '../../components/ui';
import { C, dayLabel, Donut, FlowChart, fmtSigned, Funnel, HBars, HourBars, Legend, LineChart, PairBars, Spark } from '../../components/charts';
import type { Analytics, Kpi } from '../../types';

const PERIODS = [
  { value: '7', label: '7 kun' },
  { value: '30', label: '30 kun' },
  { value: '90', label: '90 kun' },
];

const money = (n: number) => Math.round(n).toLocaleString('ru-RU').replace(/ |,/g, ' ');

/** O'zgarish foizi. invert=true — kamaygani yaxshi (masalan muddati o'tganlar) */
function Delta({ k, invert, suffix = '%' }: { k: Kpi; invert?: boolean; suffix?: string }) {
  if (!k.prev && !k.value) return <span className="delta flat">—</span>;
  if (!k.prev) return <span className={'delta ' + (invert ? 'down' : 'up')}>yangi</span>;
  const pct = suffix === 'pp' ? Math.round((k.value - k.prev) * 10) / 10 : Math.round(((k.value - k.prev) / k.prev) * 100);
  if (pct === 0) return <span className="delta flat">0{suffix === 'pp' ? ' p.p.' : '%'}</span>;
  const good = invert ? pct < 0 : pct > 0;
  return (
    <span className={'delta ' + (good ? 'up' : 'down')} title="oldingi shu davrga nisbatan">
      {pct > 0 ? '▲' : '▼'} {Math.abs(pct)}{suffix === 'pp' ? ' p.p.' : '%'}
    </span>
  );
}

function KpiTile({ label, k, spark, color, invert, unit = '', suffix }: { label: string; k: Kpi; spark?: number[]; color?: string; invert?: boolean; unit?: string; suffix?: string }) {
  return (
    <div className="kpi">
      <span className="k-label">{label}</span>
      <div className="k-val">
        <b>{money(k.value)}{unit}</b>
        <Delta k={k} invert={invert} suffix={suffix} />
      </div>
      <span className="k-sub">oldingi davr: {money(k.prev)}{unit}</span>
      {spark && <Spark values={spark} color={color} />}
    </div>
  );
}

function Panel({ title, hint, right, children }: { title: string; hint?: string; right?: ReactNode; children: ReactNode }) {
  return (
    <section className="panel">
      <div className="panel-h">
        <div>
          <h2>{title}</h2>
          {hint && <p>{hint}</p>}
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}

export default function Dashboard() {
  const nav = useNavigate();
  const [days, setDays] = useState('30');
  const [showTable, setShowTable] = useState(false);
  const { data: a, error, loading, reload } = useFetch(() => api.get<Analytics>(`/admin/analytics?days=${days}`), [days]);

  const s = a?.series ?? [];
  const labels = s.map((d) => d.date);
  const col = (k: keyof Analytics['series'][number]) => s.map((d) => Number(d[k]));
  const k = a?.kpis;
  const inflow = k ? k.newLoads.value : 0;
  const outflow = k ? k.closed.value + k.expired.value : 0;

  return (
    <div className="page" style={{ gap: 12 }}>
      <div className="header">
        <div className="titles">
          <span className="badge amber" style={{ alignSelf: 'flex-start', fontSize: 11, padding: '3px 8px' }}>ADMIN</span>
          <h1>Boshqaruv paneli</h1>
        </div>
        <Link to="/" className="icon-btn" aria-label="Haydovchi ko‘rinishi"><I.pin /></Link>
        <Link to="/admin/new" className="icon-btn primary" aria-label="Yuk qo‘shish"><I.plus /></Link>
      </div>

      <Seg value={days} onChange={setDays} options={PERIODS} />
      {a && <span style={{ fontSize: 12, color: 'var(--muted)', marginTop: -4 }}>{dayLabel(a.from)} — {dayLabel(a.to)} · oldingi {a.days} kun bilan solishtirilgan</span>}

      {error && <ErrorBox msg={error} retry={reload} />}
      {loading && !a && <><Skeleton h={90} n={1} /><Skeleton h={110} n={2} /><Skeleton h={220} n={1} /></>}

      {a && k && (
        <>
          {/* ---- Hozirgi holat ---- */}
          <div className="kpi-grid">
            <button className="kpi hero" onClick={() => nav('/admin/loads')} style={{ border: 0, textAlign: 'left' }}>
              <div style={{ width: 46, height: 46, borderRadius: 14, background: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <I.truck size={24} color="#fff" />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: 1 }}>
                <span className="k-label">Hozir faol yuklar</span>
                <b style={{ fontSize: 30, letterSpacing: '-0.02em' }}>{k.activeNow}</b>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, fontSize: 12, color: 'var(--dark-muted)' }}>
                <span>Bugun tugaydi: <b style={{ color: '#ffd59a' }}>{k.expiringToday}</b></span>
                <span>Obunalar: <b style={{ color: '#fff' }}>{k.activeSubs}</b></span>
                <span>Foydalanuvchi: <b style={{ color: '#fff' }}>{k.totalUsers}</b></span>
              </div>
            </button>
            <KpiTile label="📥 Kirim: yangi yuklar" k={k.newLoads} spark={col('newLoads')} color={C.s1} />
            <KpiTile label="✅ Yopilgan (yuk olindi)" k={k.closed} spark={col('closed')} color={C.s3} />
            <KpiTile label="⌛ Muddati o‘tgan" k={k.expired} spark={col('expired')} color={C.s2} invert />
            <KpiTile label="🎯 Konversiya" k={k.conversion} unit="%" suffix="pp" />
            <KpiTile label="👁 Ko‘rishlar" k={k.views} spark={col('views')} color={C.s1} />
            <KpiTile label="📞 Murojaatlar" k={k.contacts} spark={col('contacts')} color={C.s2} />
            <KpiTile label="👥 Faol foydalanuvchilar" k={k.activeUsers} />
            <KpiTile label="🆕 Yangi foydalanuvchilar" k={k.newUsers} spark={col('newUsers')} color={C.s3} />
            <KpiTile label="🔔 Yangi obunalar" k={k.newSubs} />
            <KpiTile label="⭐ Saqlashlar" k={k.saves} />
          </div>

          {/* ---- Kirim / chiqim ---- */}
          <Panel
            title="Kirim va chiqim"
            hint="Yuqorida — qo‘shilgan yuklar, pastda — yopilgan va muddati o‘tganlar"
            right={<button className="link" onClick={() => setShowTable((v) => !v)}>{showTable ? 'Grafik' : 'Jadval'}</button>}
          >
            <div style={{ display: 'flex', gap: 8 }}>
              <div className="money" style={{ flex: 1, gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
                <div className="m"><span>Kirim</span><b style={{ color: 'var(--accent-ink)' }}>+{inflow}</b></div>
                <div className="m"><span>Chiqim</span><b>−{outflow}</b></div>
                <div className="m"><span>Sof</span><b style={{ color: inflow - outflow >= 0 ? 'var(--green)' : 'var(--red)' }}>{fmtSigned(inflow - outflow)}</b></div>
              </div>
            </div>
            {showTable ? (
              <div style={{ maxHeight: 280, overflowY: 'auto' }}>
                <table className="tbl">
                  <thead><tr><th>Sana</th><th>Kirim</th><th>Yopildi</th><th>Muddati o‘tdi</th><th>Ko‘rish</th><th>Murojaat</th></tr></thead>
                  <tbody>
                    {[...s].reverse().map((d) => (
                      <tr key={d.date}><td>{dayLabel(d.date)}</td><td>{d.newLoads}</td><td>{d.closed}</td><td>{d.expired}</td><td>{d.views}</td><td>{d.contacts}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <>
                <FlowChart labels={labels} inflow={col('newLoads')} outA={col('closed')} outB={col('expired')} names={['Qo‘shildi', 'Yopildi', 'Muddati o‘tdi']} />
                <Legend items={[{ color: C.s1, label: 'Qo‘shildi', value: inflow }, { color: C.s3, label: 'Yopildi', value: k.closed.value }, { color: C.s2, label: 'Muddati o‘tdi', value: k.expired.value }]} />
              </>
            )}
          </Panel>

          {/* ---- Pul qiymati ---- */}
          <Panel title="Yuklar qiymati" hint="Narxi ko‘rsatilgan yuklar bo‘yicha, valyutalar alohida">
            {a.money.length === 0 && <div className="viz-empty">Bu davrda narxli yuk yo‘q</div>}
            {a.money.map((m) => (
              <div key={m.currency} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <span className="label-sm">{m.currency} · {m.symbol}</span>
                <div className="money">
                  <div className="m"><span>E’lon qilingan qiymat</span><b>{money(m.posted)} {m.symbol}</b><em>{m.postedCount} ta yuk</em></div>
                  <div className="m"><span>Bajarilgan (yopilgan)</span><b style={{ color: 'var(--green)' }}>{money(m.closed)} {m.symbol}</b><em>{m.closedCount} ta yuk</em></div>
                  <div className="m"><span>O‘rtacha narx</span><b>{money(m.avg)} {m.symbol}</b><em>bir yuk uchun</em></div>
                  <div className="m"><span>Bajarilish ulushi</span><b>{m.posted ? Math.round((m.closed / m.posted) * 100) : 0}%</b><em>qiymat bo‘yicha</em></div>
                </div>
              </div>
            ))}
          </Panel>

          {/* ---- Qiziqish ---- */}
          <Panel title="Qiziqish" hint="Yuklarni ko‘rish va yuk egasiga murojaatlar (qo‘ng‘iroq + Telegram)">
            <LineChart labels={labels} series={[{ name: 'Ko‘rishlar', color: C.s1, values: col('views') }, { name: 'Murojaatlar', color: C.s2, values: col('contacts') }]} />
            <Legend items={[{ color: C.s1, label: 'Ko‘rishlar', value: k.views.value }, { color: C.s2, label: 'Murojaatlar', value: k.contacts.value }]} />
          </Panel>

          {/* ---- Platformalar ---- */}
          <Panel title="Foydalanish: Mini App va bot" hint="Kunlik ochilishlar (foydalanuvchi har 30 daqiqada bir marta hisoblanadi)">
            <LineChart labels={labels} series={[{ name: 'Mini App', color: C.s1, values: col('appOpens') }, { name: 'Bot', color: C.s3, values: col('botOpens'), dashed: true }]} height={150} />
            <Legend items={[{ color: C.s1, label: 'Mini App', value: a.channel.app }, { color: C.s3, label: 'Bot', value: a.channel.bot, dashed: true }]} />
          </Panel>

          <div className="two-col">
            <Panel title="Murojaat usuli">
              <Donut
                center={String(a.contactSplit.calls + a.contactSplit.tg)}
                sub="murojaat"
                parts={[{ name: 'Qo‘ng‘iroq', value: a.contactSplit.calls, color: C.s1 }, { name: 'Telegram', value: a.contactSplit.tg, color: C.s3 }]}
              />
            </Panel>
            <Panel title="Transport turlari" hint="Davrda qo‘shilgan yuklar">
              <Donut
                center={String(a.trucks.reduce((x, t) => x + t.value, 0))}
                sub="yuk"
                parts={(() => {
                  // 3 tadan ortig'i "Boshqa"ga yig'iladi (ranglar farqlanib tursin)
                  const top = a.trucks.slice(0, 3);
                  const rest = a.trucks.slice(3).reduce((x, t) => x + t.value, 0);
                  const colors = [C.s1, C.s2, C.s3];
                  return [...top.map((t, i) => ({ name: t.name, value: t.value, color: colors[i] })), ...(rest ? [{ name: 'Boshqa', value: rest, color: C.muted }] : [])];
                })()}
              />
            </Panel>
          </div>

          <Panel title="Top yo‘nalishlar" hint="Davrda eng ko‘p yuk qo‘shilgan yo‘nalishlar">
            <HBars items={a.topRoutes.map((r) => ({ name: r.name, value: r.loads, sub: `${r.views} ko‘rish · ${r.contacts} murojaat` }))} />
          </Panel>

          <Panel title="Eng qiziqarli yuklar" hint="Murojaatlar soni bo‘yicha">
            {a.topLoads.length === 0 && <div className="viz-empty">Bu davrda murojaat bo‘lmagan</div>}
            {a.topLoads.length > 0 && (
              <div className="list" style={{ margin: '0 -4px' }}>
                {a.topLoads.map((l) => (
                  <button key={l.id} className="row" onClick={() => nav(`/admin/edit/${l.id}`)} style={{ paddingLeft: 4, paddingRight: 4 }}>
                    <span className="grow">
                      <span className="t" style={{ fontSize: 14 }}>№{l.id} · {l.route}</span>
                      <span className="s">{l.title} · 👁 {l.views} · 📞 {l.calls} · ✈️ {l.tg}</span>
                    </span>
                    <span className={'badge ' + (l.conversion >= 20 ? 'green' : 'gray')}>{l.conversion}%</span>
                  </button>
                ))}
              </div>
            )}
          </Panel>

          <Panel title="Talab va taklif" hint="Viloyatdan obuna bo‘lgan haydovchilar va hozirgi faol yuklar. «Yuk kam» — haydovchi ko‘p, yuk yetishmaydi.">
            <PairBars items={a.demandSupply.map((d) => ({ name: d.name, a: d.subscribers, b: d.loads }))} aName="Obunachi haydovchilar" bName="Faol yuklar" />
          </Panel>

          <Panel title="Yuk turlari" hint="Davrda eng ko‘p qo‘shilgan yuk nomlari">
            <HBars items={a.cargo} color={C.s3} />
          </Panel>

          <Panel title="Faol soatlar" hint="Barcha harakatlar soatlar bo‘yicha (mahalliy vaqt)">
            <HourBars hours={a.hours} />
          </Panel>

          <Panel title="Foydalanuvchi voronkasi" hint="Ro‘yxatdan murojaatgacha">
            <Funnel steps={a.funnel} />
          </Panel>

          <div className="btn-grid" style={{ ['--cols' as string]: 2 }}>
            <Link to="/admin/loads" className="btn soft md">Barcha yuklar</Link>
            <Link to="/admin/users" className="btn soft md">Foydalanuvchilar</Link>
          </div>
        </>
      )}
      <AdminNav />
    </div>
  );
}
