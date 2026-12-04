import { useState } from 'react';
import { api } from '../../api';
import { I } from '../../components/Icons';
import { AdminNav, ErrorBox, Header, Sheet, Skeleton, Toggle, useFetch } from '../../components/ui';
import { alertMsg, confirm, haptic, useBackButton } from '../../tg';
import type { Country, Region } from '../../types';

export default function Regions() {
  useBackButton('/admin/settings');
  const { data, setData, error, loading, reload } = useFetch(() => api.get<Country[]>('/admin/regions'));
  const [open, setOpen] = useState<number | null>(null);
  const [newName, setNewName] = useState('');
  // window.prompt Telegram ichida ishonchsiz, shuning uchun o'zimizning oyna
  const [dialog, setDialog] = useState<{ kind: 'country' } | { kind: 'rename'; region: Region } | null>(null);
  const [dialogText, setDialogText] = useState('');

  const run = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      haptic.ok();
    } catch (e) {
      haptic.err();
      alertMsg((e as Error).message);
    }
    reload();
  };

  const addCountry = () => {
    setDialogText('');
    setDialog({ kind: 'country' });
  };

  const saveDialog = async () => {
    const name = dialogText.trim();
    if (!name || !dialog) return;
    if (dialog.kind === 'country') await run(() => api.post('/admin/countries', { name }));
    else if (name !== dialog.region.name) await run(() => api.patch(`/admin/regions/${dialog.region.id}`, { name }));
    setDialog(null);
  };

  const addRegion = async (countryId: number) => {
    if (!newName.trim()) return;
    await run(() => api.post('/admin/regions', { countryId, name: newName.trim() }));
    setNewName('');
  };

  const toggleRegion = (c: Country, r: Region, v: boolean) => {
    setData((list) => list?.map((x) => (x.id !== c.id ? x : { ...x, regions: x.regions.map((y) => (y.id === r.id ? { ...y, isActive: v } : y)) })) ?? null);
    void api.patch(`/admin/regions/${r.id}`, { isActive: v }).catch(() => reload());
  };

  /** Viloyatni bir pog'ona yuqoriga/pastga surish */
  const move = async (c: Country, idx: number, dir: -1 | 1) => {
    const list = [...c.regions];
    const j = idx + dir;
    if (j < 0 || j >= list.length) return;
    [list[idx], list[j]] = [list[j], list[idx]];
    setData((all) => all?.map((x) => (x.id === c.id ? { ...x, regions: list } : x)) ?? null);
    haptic.select();
    await api.post('/admin/regions/reorder', { ids: list.map((r) => r.id) }).catch(() => reload());
  };

  const rename = (r: Region) => {
    setDialogText(r.name);
    setDialog({ kind: 'rename', region: r });
  };

  const remove = async (r: Region) => {
    if (await confirm(`“${r.name}” o‘chirilsinmi?`)) await run(() => api.del(`/admin/regions/${r.id}`));
  };

  return (
    <div className="page">
      <Header
        back="/admin/settings"
        title="Hududlar"
        sub="Haydovchilar tanlaydigan ro‘yxat"
        right={<button className="btn md" onClick={addCountry}><I.plus size={18} />Davlat</button>}
      />
      {error && <ErrorBox msg={error} retry={reload} />}
      {loading && !data && <Skeleton h={54} n={4} />}

      {data?.map((c) => {
        const isOpen = open === c.id;
        return (
          <div key={c.id} className="list">
            <div className="row" style={isOpen ? { background: 'var(--dark)', color: '#fff' } : undefined}>
              <button style={{ all: 'unset', flex: 1, display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer', minHeight: 36 }} onClick={() => { setOpen(isOpen ? null : c.id); setNewName(''); }}>
                <span className="grow">
                  <span className="t" style={!c.isActive ? { color: 'var(--muted)' } : undefined}>{c.name}</span>
                  <span className="s" style={isOpen ? { color: 'var(--dark-muted)' } : undefined}>
                    {c.regions.length} viloyat · {c.total} faol yuk{c.isActive ? '' : ' · yashirin'}
                  </span>
                </span>
                {isOpen ? <I.up size={18} /> : <I.down size={18} color="var(--muted)" />}
              </button>
              <Toggle on={!!c.isActive} label={c.isActive ? 'Ko‘rinadi' : 'Yashirin'} onChange={(v) => run(() => api.patch(`/admin/countries/${c.id}`, { isActive: v }))} />
            </div>

            {isOpen && (
              <>
                {c.regions.map((r, i) => (
                  <div key={r.id} className={'row' + (r.isActive ? '' : ' dim')} style={{ gap: 8, paddingLeft: 10 }}>
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      <button className="icon-btn sm" style={{ height: 22, background: 'none' }} aria-label="Yuqoriga" onClick={() => move(c, i, -1)} disabled={i === 0}><I.up size={14} /></button>
                      <button className="icon-btn sm" style={{ height: 22, background: 'none' }} aria-label="Pastga" onClick={() => move(c, i, 1)} disabled={i === c.regions.length - 1}><I.down size={14} /></button>
                    </div>
                    <button style={{ all: 'unset', flex: 1, cursor: 'pointer' }} className="grow" onClick={() => rename(r)}>
                      <span className="t" style={{ fontWeight: 500 }}>{r.name}</span>
                    </button>
                    <span style={{ fontSize: 12, color: 'var(--muted)' }}>{r.isActive ? `${r.count} yuk` : 'yashirin'}</span>
                    {r.count === 0 && (
                      <button className="icon-btn sm" aria-label="O‘chirish" onClick={() => remove(r)}><I.trash size={15} /></button>
                    )}
                    <Toggle on={!!r.isActive} label={r.isActive ? 'Ko‘rinadi' : 'Yashirin'} onChange={(v) => toggleRegion(c, r, v)} />
                  </div>
                ))}
                <div className="row" style={{ gap: 8 }}>
                  <label className="field" style={{ flex: 1 }}>
                    <input placeholder="Yangi viloyat yoki shahar nomi" aria-label="Yangi viloyat nomi" value={newName} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addRegion(c.id)} />
                  </label>
                  <button className="btn md soft" onClick={() => addRegion(c.id)}>Qo‘shish</button>
                </div>
              </>
            )}
          </div>
        );
      })}
      <Sheet open={!!dialog} onClose={() => setDialog(null)}>
        <h2 style={{ fontSize: 18 }}>{dialog?.kind === 'country' ? 'Yangi davlat' : 'Nomini o‘zgartirish'}</h2>
        <label className="field">
          Nomi
          <input autoFocus value={dialogText} onChange={(e) => setDialogText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && saveDialog()} />
        </label>
        <button className="btn" onClick={saveDialog}>Saqlash</button>
      </Sheet>
      <AdminNav />
    </div>
  );
}
