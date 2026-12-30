import React, { useEffect, useState } from 'react';
import { UserPlus } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api';
import { DepartmentRef, User, UserRole } from '../../types';
import { LoadingSpinner } from '../../components/ui/Badges';

export function AdminUsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [departments, setDepartments] = useState<DepartmentRef[]>([]);
  const [loading, setLoading] = useState(true);
  const [roleFilter, setRoleFilter] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'officer' as UserRole,
    departmentId: '',
    badgeNumber: '',
  });

  const load = async () => {
    setLoading(true);
    const params = roleFilter ? `?role=${roleFilter}&limit=100` : '?limit=100';
    try {
      const [uRes, dRes] = await Promise.all([api.get(`/users${params}`), api.get('/departments')]);
      setUsers(uRes.data.data || []);
      setDepartments(dRes.data.data || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [roleFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    setErr('');
    try {
      await api.post('/users', {
        ...form,
        departmentId: form.departmentId || null,
      });
      setForm({ name: '', email: '', password: '', role: 'officer', departmentId: '', badgeNumber: '' });
      setMsg('User account provisioned.');
      await load();
    } catch (error) {
      setErr(getApiErrorMessage(error));
    }
  };

  const toggleActive = async (u: User) => {
    await api.patch(`/users/${u._id}`, { isActive: !u.isActive });
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">User &amp; Role Management</h1>
          <p className="text-sm text-slate-500">Provision officers, field workers, and administrators with department scoping.</p>
        </div>
        <select className="input-field !w-auto" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
          <option value="">All Roles</option>
          <option value="admin">Admins</option>
          <option value="officer">Officers</option>
          <option value="field_worker">Field Workers</option>
          <option value="citizen">Citizens</option>
        </select>
      </div>

      {msg && <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-2 text-sm text-emerald-800">{msg}</div>}
      {err && <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-2 text-sm text-red-700">{err}</div>}

      <form onSubmit={handleCreate} className="card p-5 space-y-3">
        <h2 className="text-sm font-bold text-navy-900 flex items-center gap-2">
          <UserPlus className="w-4 h-4 text-teal-600" /> Provision Staff / User Account
        </h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <input required className="input-field" placeholder="Full Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <input required type="email" className="input-field" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <input required minLength={8} type="password" className="input-field" placeholder="Password (8+)" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          <select className="input-field" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}>
            <option value="officer">Officer</option>
            <option value="field_worker">Field Worker</option>
            <option value="admin">Admin</option>
            <option value="citizen">Citizen</option>
          </select>
          <select className="input-field" value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })}>
            <option value="">No Department</option>
            {departments.map((d) => (
              <option key={d._id} value={d._id}>{d.code} — {d.name}</option>
            ))}
          </select>
          <button type="submit" className="btn-primary">Create User</button>
        </div>
      </form>

      <div className="card overflow-hidden">
        {loading ? (
          <LoadingSpinner />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 text-left">Name / Email</th>
                  <th className="px-4 py-3 text-left">Role</th>
                  <th className="px-4 py-3 text-left">Department</th>
                  <th className="px-4 py-3 text-left">Badge</th>
                  <th className="px-4 py-3 text-left">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u._id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-navy-900">{u.name}</div>
                      <div className="text-xs text-slate-500">{u.email}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded bg-navy-900 text-teal-300">
                        {u.role.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      {typeof u.departmentId === 'object' && u.departmentId ? u.departmentId.name : '—'}
                    </td>
                    <td className="px-4 py-3 text-xs font-mono text-slate-500">{u.badgeNumber || '—'}</td>
                    <td className="px-4 py-3">
                      <span className={`text-xs font-semibold ${u.isActive ? 'text-emerald-700' : 'text-red-600'}`}>
                        {u.isActive ? 'Active' : 'Disabled'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button onClick={() => toggleActive(u)} className="btn-secondary !py-1 !px-2.5 !text-xs">
                        {u.isActive ? 'Disable' : 'Enable'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
