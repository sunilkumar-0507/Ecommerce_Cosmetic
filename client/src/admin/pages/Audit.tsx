import { useSearchParams } from 'react-router-dom';
import { adminApi } from '../api';
import { useAsync } from '../../lib/useAsync';
import { ErrorState, Pagination } from '../../components/ui';
import { FilterSelect, PageHeader, Table, Td, Th } from '../components/kit';
import { dateTime } from '../../lib/format';

const ENTITIES = ['product', 'category', 'order', 'user', 'coupon', 'review', 'content', 'page', 'settings', 'attribute', 'upload'];

export default function Audit() {
  const [sp, setSp] = useSearchParams();
  const q = { entity_type: sp.get('entity_type') || undefined, page: Number(sp.get('page') || 1) };
  const { data, loading, error, reload } = useAsync(() => adminApi.audit(q), [sp.toString()]);
  const set = (k: string, v: string) => { const n = new URLSearchParams(sp); if (v) n.set(k, v); else n.delete(k); if (k !== 'page') n.delete('page'); setSp(n); };
  return (
    <div>
      <PageHeader title="Audit log" crumbs={[{ label: 'Audit log' }]} subtitle="Product changes, stock adjustments, order status changes, role changes and settings updates." />
      <div className="mb-4"><FilterSelect label="Entity" value={q.entity_type || ''} onChange={(v) => set('entity_type', v)} options={[{ value: '', label: 'All entities' }, ...ENTITIES.map((e) => ({ value: e, label: e }))]} /></div>
      {error ? <ErrorState error={error} onRetry={reload} /> : (
        <Table colSpan={5} loading={loading} empty={!loading && !data?.items.length ? 'No activity recorded.' : null} head={<tr><Th>When</Th><Th>Who</Th><Th>Action</Th><Th>Entity</Th><Th>Details</Th></tr>}>
          {data?.items.map((a) => (
            <tr key={a.id} className="align-top">
              <Td className="whitespace-nowrap text-mist">{dateTime(a.created_at)}</Td>
              <Td>{a.user_name || 'System'}<span className="block text-xs text-mist">{a.user_email}{a.ip ? ` · ${a.ip}` : ''}</span></Td>
              <Td className="font-mono text-xs text-forest">{a.action}</Td>
              <Td className="text-mist">{a.entity_type}{a.entity_id ? ` #${a.entity_id}` : ''}</Td>
              <Td>{a.details ? <pre className="max-w-md overflow-x-auto whitespace-pre-wrap break-words text-[11px] text-mist">{JSON.stringify(typeof a.details === 'string' ? JSON.parse(a.details) : a.details, null, 1)}</pre> : '—'}</Td>
            </tr>
          ))}
        </Table>
      )}
      {data && <div className="mt-6"><Pagination page={data.page} pages={data.pages} onPage={(n) => set('page', String(n))} /></div>}
    </div>
  );
}
