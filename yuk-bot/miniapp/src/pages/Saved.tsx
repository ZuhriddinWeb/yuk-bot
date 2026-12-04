import { useState } from 'react';
import { api } from '../api';
import { I } from '../components/Icons';
import { LoadCard } from '../components/LoadCard';
import { DriverNav, Empty, ErrorBox, Header, Seg, Skeleton, useFetch } from '../components/ui';
import { useStore } from '../store';
import type { Load } from '../types';

export default function Saved() {
  const { savedIds, toggleSave } = useStore();
  const { data, error, loading, reload } = useFetch(() => api.get<(Load & { isActive: boolean })[]>('/saved'));
  const [tab, setTab] = useState<'active' | 'ended'>('active');

  // Shu sahifada olib tashlangan yuk darhol yo'qoladi
  const all = (data ?? []).filter((l) => savedIds.has(l.id));
  const active = all.filter((l) => l.isActive);
  const ended = all.filter((l) => !l.isActive);
  const list = tab === 'active' ? active : ended;

  return (
    <div className="page">
      <Header title="Saqlangan" sub="Keyinroq bog‘lanish uchun belgilagan yuklaringiz" />
      <Seg
        value={tab}
        onChange={setTab}
        options={[
          { value: 'active', label: `Faol · ${active.length}` },
          { value: 'ended', label: `Tugagan · ${ended.length}` },
        ]}
      />
      {error && <ErrorBox msg={error} retry={reload} />}
      {loading && !data && <Skeleton h={200} n={2} />}
      {list.map((l) => (
        <LoadCard key={l.id} load={l} saved onToggleSave={() => toggleSave(l.id)} />
      ))}
      {data && list.length === 0 && (
        <Empty icon={<I.bookmark size={24} color="var(--muted)" />}>
          {tab === 'active' ? 'Yuk kartochkasidagi belgini bosing — u shu yerda saqlanadi' : 'Muddati tugagan saqlangan yuk yo‘q'}
        </Empty>
      )}
      <DriverNav />
    </div>
  );
}
