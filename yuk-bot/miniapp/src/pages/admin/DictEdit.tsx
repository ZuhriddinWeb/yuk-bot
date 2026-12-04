import { useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { api } from '../../api';
import { I } from '../../components/Icons';
import { AdminNav, ErrorBox, Header, Sheet, Skeleton, Toggle, useFetch } from '../../components/ui';
import { useStore } from '../../store';
import { alertMsg, confirm, haptic, useBackButton } from '../../tg';
import { DICT_TITLES, type DictItem, type DictKind } from '../../types';

type AdminDicts = Record<DictKind, DictItem[]>;

/** Bitta spravochnikni tahrirlash: qo'shish, nomini o'zgartirish, yashirish, tartiblash, o'chirish */
export default function DictEdit() {
  useBackButton('/admin/settings');
  const { kind } = useParams() as { kind: DictKind };
  const { reloadDicts } = useStore();
  const { data, setData, error, loading, reload } = useFetch(() => api.get<AdminDicts>('/admin/dicts'));
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [edit, setEdit] = useState<DictItem | null>(null);
  const [editName, setEditName] = useState('');

  if (!DICT_TITLES[kind]) return <Navigate to="/admin/settings" replace />;
  const isCurrency = kind === 'currency';
  const items = data?.[kind] ?? [];

  const after = async () => {
    await Promise.all([reload(), reloadDicts()]);
  };

  const run = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      haptic.ok();
    } catch (e) {
      haptic.err();
      alertMsg((e as Error).message);
    }
    await after();
  };

  const add = async () => {
    // Bir nechtasini vergul bilan kiritish mumkin (valyutadan tashqari)
    const names = isCurrency ? [name.trim()] : name.split(',').map((s) => s.trim()).filter(Boolean);
    if (!names.length || (isCurrency && !code.trim())) return;
    await run(async () => {
      for (const n of names) await api.post('/admin/dicts', { kind, name: n, code: isCurrency ? code.trim() : null });
    });
    setName('');
    setCode('');
  };

  const toggle = (it: DictItem, v: boolean) => {
    setData((d) => (d ? { ...d, [kind]: d[kind].map((x) => (x.id === it.id ? { ...x, isActive: v } : x)) } : d));
    void api.patch(`/admin/dicts/${it.id}`, { isActive: v }).then(reloadDicts).catch((e: Error) => {
      alertMsg(e.message);
      void after();
    });
  };

  const move = async (idx: number, dir: -1 | 1) => {
    const list = [...items];
    const j = idx + dir;
    if (j < 0 || j >= list.length) return;
    [list[idx], list[j]] = [list[j], list[idx]];
    setData((d) => (d ? { ...d, [kind]: list } : d));
    haptic.select();
    await api.post('/admin/dicts/reorder', { kind, ids: list.map((x) => x.id) }).then(reloadDicts).catch(() => after());
  };

  const remove = async (it: DictItem) => {
    if (await confirm(`“${it.name}” o‘chirilsinmi?\nEski yuklarda bu nom saqlanib qoladi.`)) await run(() => api.del(`/admin/dicts/${it.id}`));
  };

  const saveEdit = async () => {
    if (!edit || !editName.trim()) return;
    await run(() => api.patch(`/admin/dicts/${edit.id}`, { name: editName.trim() }));
    setEdit(null);
  };

  return (
    <div className="page">
      <Header back="/admin/settings" title={DICT_TITLES[kind].title} sub={DICT_TITLES[kind].hint} />

      <div className="card tight">
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
          {isCurrency && (
            <label className="field" style={{ width: 90 }}>Kod
              <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="EUR" maxLength={8} />
            </label>
          )}
          <label className="field" style={{ flex: 1 }}>
            {isCurrency ? 'Belgi' : 'Yangi nom (vergul bilan bir nechta)'}
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder={isCurrency ? '€' : 'Masalan: Tent, Ref'} onKeyDown={(e) => e.key === 'Enter' && add()} />
          </label>
          <button className="btn md" onClick={add} aria-label="Qo‘shish"><I.plus size={18} /></button>
        </div>
      </div>

      {error && <ErrorBox msg={error} retry={reload} />}
      {loading && !data && <Skeleton h={54} n={4} />}

      {items.length > 0 && (
        <div className="list">
          {items.map((it, i) => (
            <div key={it.id} className={'row' + (it.isActive ? '' : ' dim')} style={{ gap: 8, paddingLeft: 10 }}>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <button className="icon-btn sm" style={{ height: 22, background: 'none' }} aria-label="Yuqoriga" onClick={() => move(i, -1)} disabled={i === 0}><I.up size={14} /></button>
                <button className="icon-btn sm" style={{ height: 22, background: 'none' }} aria-label="Pastga" onClick={() => move(i, 1)} disabled={i === items.length - 1}><I.down size={14} /></button>
              </div>
              <button style={{ all: 'unset', flex: 1, cursor: 'pointer', minWidth: 0 }} onClick={() => { setEdit(it); setEditName(it.name); }}>
                <span className="t" style={{ fontWeight: 500 }}>{it.name}</span>
                {it.code && <span className="s" style={{ marginLeft: 8 }}>{it.code}</span>}
              </button>
              <button className="icon-btn sm" aria-label="O‘chirish" onClick={() => remove(it)}><I.trash size={15} /></button>
              <Toggle on={!!it.isActive} label={it.isActive ? 'Faol' : 'Yashirin'} onChange={(v) => toggle(it, v)} />
            </div>
          ))}
        </div>
      )}
      {data && items.length === 0 && <div className="empty">Ro‘yxat bo‘sh. Yuqorida qo‘shing.</div>}

      <p style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.5 }}>
        Yashirilgan element yangi yuk qo‘shishda va filtrlarda chiqmaydi, eski yuklarda esa saqlanib qoladi.
        {kind === 'truck' && ' Nomini o‘zgartirsangiz, eski yuklar va obunalar ham yangilanadi.'}
      </p>

      <Sheet open={!!edit} onClose={() => setEdit(null)}>
        <h2 style={{ fontSize: 18 }}>Nomini o‘zgartirish</h2>
        <label className="field">{isCurrency ? `Belgi (${edit?.code})` : 'Nomi'}
          <input autoFocus value={editName} onChange={(e) => setEditName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && saveEdit()} />
        </label>
        <button className="btn" onClick={saveEdit}>Saqlash</button>
      </Sheet>
      <AdminNav />
    </div>
  );
}
