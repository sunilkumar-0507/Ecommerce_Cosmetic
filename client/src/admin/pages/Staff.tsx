import { useState } from 'react';
import { adminApi, type Staff as StaffT } from '../api';
import { ApiError } from '../../api/client';
import { useAsync } from '../../lib/useAsync';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Checkbox, ErrorState, Input, Modal } from '../../components/ui';
import { Icon } from '../../components/ui/Icon';
import { Card, PageHeader, Table, Td, Th } from '../components/kit';
import { date, dateTime } from '../../lib/format';

export default function Staff() {
  const { user } = useAuth();
  const toast = useToast();
  const staff = useAsync(() => adminApi.staff(), []);
  const roles = useAsync(() => adminApi.roles(), []);
  const [edit, setEdit] = useState<{ u: StaffT; roles: string[] } | null>(null);
  const [create, setCreate] = useState<{ email: string; first_name: string; last_name: string; password: string; roles: string[] } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const isSuper = user?.roles.includes('super_admin');
  const roleName = (c: string) => roles.data?.items.find((r) => r.code === c)?.name || c;
  // The server enforces these rules; the UI mirrors them to avoid confusing errors.
  const assignable = (code: string) => code !== 'super_admin' || isSuper;

  const run = async (fn: () => Promise<unknown>, msg: string) => {
    setBusy(true); setErrors({});
    try { await fn(); toast(msg); staff.reload(); return true; } catch (e) { const ae = e as ApiError; setErrors(ae.fields || {}); toast(ae.message, 'error'); return false; } finally { setBusy(false); }
  };
  const RolePicker = ({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) => (
    <fieldset className="space-y-2"><legend className="mb-1 text-[13px] font-semibold text-forest">Roles</legend>
      {roles.data?.items.map((r) => <Checkbox key={r.code} label={r.name} description={r.description} disabled={!assignable(r.code)} checked={value.includes(r.code)} onChange={(on) => onChange(on ? [...value, r.code] : value.filter((x) => x !== r.code))} />)}
      {errors.roles && <p className="text-[13px] text-[#9B2C2C]">{errors.roles}</p>}
    </fieldset>
  );

  if (staff.error) return <ErrorState error={staff.error} onRetry={staff.reload} />;
  return (
    <div>
      <PageHeader title="Staff & roles" crumbs={[{ label: 'Staff' }]} subtitle="Staff accounts can only be created here. Public registration always creates customer accounts." actions={<Button size="sm" onClick={() => { setErrors({}); setCreate({ email: '', first_name: '', last_name: '', password: '', roles: [] }); }}><Icon name="plus" className="h-4 w-4" />Add staff member</Button>} />
      <Table colSpan={5} loading={staff.loading} head={<tr><Th>Name</Th><Th>Roles</Th><Th>Last sign-in</Th><Th>Status</Th><Th className="text-right">Actions</Th></tr>}>
        {staff.data?.items.map((s) => {
          const self = s.id === user?.id;
          const locked = self || (s.roles.includes('super_admin') && !isSuper);
          return (
            <tr key={s.id} className="hover:bg-ivory/50">
              <Td><span className="font-semibold text-forest">{s.first_name} {s.last_name}</span>{self && <span className="ml-2 text-xs text-mist">(you)</span>}<span className="block text-xs text-mist">{s.email} · since {date(s.created_at)}</span></Td>
              <Td><div className="flex flex-wrap gap-1">{s.roles.map((r) => <Badge key={r} tone={r === 'super_admin' ? 'forest' : 'sage'}>{roleName(r)}</Badge>)}</div></Td>
              <Td className="text-mist">{s.last_login_at ? dateTime(s.last_login_at) : 'Never'}</Td>
              <Td>{s.is_active ? <Badge tone="success">Active</Badge> : <Badge tone="danger">Deactivated</Badge>}</Td>
              <Td className="text-right">{locked ? <span className="text-xs text-mist">{self ? 'Can’t edit yourself' : 'Super Admin only'}</span> : (
                <div className="flex justify-end gap-2">
                  <Button size="sm" variant="secondary" onClick={() => { setErrors({}); setEdit({ u: s, roles: s.roles }); }}>Roles</Button>
                  <Button size="sm" variant="ghost" className={s.is_active ? 'text-[#9B2C2C]' : ''} loading={busy} onClick={() => run(() => adminApi.updateStaff(s.id, { is_active: !s.is_active }), s.is_active ? 'Deactivated' : 'Reactivated')}>{s.is_active ? 'Deactivate' : 'Reactivate'}</Button>
                </div>
              )}</Td>
            </tr>
          );
        })}
      </Table>

      <Card title="Role permissions" className="mt-8">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {roles.data?.items.map((r) => <div key={r.code} className="rounded-xl border border-line p-4"><p className="font-semibold text-forest">{r.name}</p><p className="mb-3 text-xs text-mist">{r.description}</p><ul className="space-y-1 text-xs">{r.permissions.map((p) => <li key={p} className="font-mono text-forest/80">{p}</li>)}</ul></div>)}
        </div>
      </Card>

      <Modal open={!!edit} onClose={() => setEdit(null)} title={`Roles for ${edit?.u.first_name}`} footer={<><Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button><Button loading={busy} disabled={!edit?.roles.length} onClick={() => edit && run(() => adminApi.updateStaff(edit.u.id, { roles: edit.roles }), 'Roles updated').then((ok) => ok && setEdit(null))}>Save roles</Button></>}>
        {edit && <RolePicker value={edit.roles} onChange={(v) => setEdit({ ...edit, roles: v })} />}
        <p className="mt-4 text-xs text-mist">Changes take effect on the staff member’s next request and are recorded in the audit log.</p>
      </Modal>
      <Modal open={!!create} onClose={() => setCreate(null)} title="Add staff member" footer={<><Button variant="ghost" onClick={() => setCreate(null)}>Cancel</Button><Button loading={busy} onClick={() => create && run(() => adminApi.createStaff(create), 'Staff account created').then((ok) => ok && setCreate(null))}>Create account</Button></>}>
        {create && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="First name" value={create.first_name} onChange={(e) => setCreate({ ...create, first_name: e.target.value })} error={errors.first_name} />
              <Input label="Last name" optional value={create.last_name} onChange={(e) => setCreate({ ...create, last_name: e.target.value })} />
            </div>
            <Input label="Email" type="email" value={create.email} onChange={(e) => setCreate({ ...create, email: e.target.value })} error={errors.email} />
            <Input label="Temporary password" type="password" autoComplete="new-password" value={create.password} onChange={(e) => setCreate({ ...create, password: e.target.value })} error={errors.password} hint="At least 12 characters. Share it securely and ask them to change it." />
            <RolePicker value={create.roles} onChange={(v) => setCreate({ ...create, roles: v })} />
          </div>
        )}
      </Modal>
    </div>
  );
}
