import React, { useEffect, useState } from 'react';
import { Building2, Plus, Route } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api';
import { CategoryRef, DepartmentRef } from '../../types';
import { LoadingSpinner } from '../../components/ui/Badges';

export function AdminDepartmentsPage() {
  const [departments, setDepartments] = useState<DepartmentRef[]>([]);
  const [categories, setCategories] = useState<CategoryRef[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const [newDept, setNewDept] = useState({
    name: '',
    code: '',
    contactEmail: '',
    contactPhone: '',
    description: '',
  });

  const load = async () => {
    setLoading(true);
    try {
      const [dRes, cRes] = await Promise.all([api.get('/departments'), api.get('/categories')]);
      setDepartments(dRes.data.data || []);
      setCategories(cRes.data.data || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreateDept = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    setErr('');
    try {
      await api.post('/departments', newDept);
      setNewDept({ name: '', code: '', contactEmail: '', contactPhone: '', description: '' });
      setMsg('Department created successfully.');
      await load();
    } catch (error) {
      setErr(getApiErrorMessage(error));
    }
  };

  const handleRoutingChange = async (categoryId: string, departmentId: string) => {
    setMsg('');
    setErr('');
    try {
      await api.patch(`/categories/${categoryId}`, { defaultDepartmentId: departmentId });
      setMsg('Routing rule updated — new complaints will route to the updated department.');
      await load();
    } catch (error) {
      setErr(getApiErrorMessage(error));
    }
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">Departments &amp; Intelligent Routing Rules</h1>
        <p className="text-sm text-slate-500">
          Manage municipal departments and configure automatic category-to-department routing.
        </p>
      </div>

      {msg && <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-sm text-emerald-800">{msg}</div>}
      {err && <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-2.5 text-sm text-red-700">{err}</div>}

      {/* Departments Grid */}
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {departments.map((d) => (
          <div key={d._id} className="card p-5 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-navy-900 text-teal-300">
                  <Building2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-navy-900">{d.name}</h3>
                  <span className="font-mono text-[11px] font-bold text-teal-700">{d.code}</span>
                </div>
              </div>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${d.isActive !== false ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>
                {d.isActive !== false ? 'Active' : 'Inactive'}
              </span>
            </div>
            <p className="text-xs text-slate-500">{d.description}</p>
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600 tabular-nums">
              <span>{d.staffCount || 0} staff</span>
              <span>{d.stats?.open || 0} open</span>
              <span className={d.stats?.breached ? 'text-red-600 font-bold' : ''}>
                {d.stats?.breached || 0} breached
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Category -> Department Routing Matrix */}
      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
          <Route className="w-4 h-4 text-teal-600" />
          <h2 className="text-base font-bold text-navy-900">Configurable Auto-Routing Matrix</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-[11px] uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 text-left">Issue Category</th>
                <th className="px-4 py-3 text-left">Base Severity</th>
                <th className="px-4 py-3 text-left">Safety Weight</th>
                <th className="px-4 py-3 text-left">Routed Department</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {categories.map((cat) => {
                const currentDeptId =
                  typeof cat.defaultDepartmentId === 'object'
                    ? cat.defaultDepartmentId._id
                    : cat.defaultDepartmentId;
                return (
                  <tr key={cat._id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-semibold text-navy-900 flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ background: cat.color }} />
                      {cat.name}
                    </td>
                    <td className="px-4 py-3 text-xs tabular-nums">{cat.baseSeverity}/5</td>
                    <td className="px-4 py-3 text-xs tabular-nums">{cat.safetyImpactWeight}/5</td>
                    <td className="px-4 py-3">
                      <select
                        className="input-field !py-1.5 !w-auto min-w-[260px]"
                        value={currentDeptId}
                        onChange={(e) => handleRoutingChange(cat._id, e.target.value)}
                      >
                        {departments.map((d) => (
                          <option key={d._id} value={d._id}>{d.name} ({d.code})</option>
                        ))}
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Department */}
      <form onSubmit={handleCreateDept} className="card p-5 space-y-4">
        <h2 className="text-base font-bold text-navy-900 flex items-center gap-2">
          <Plus className="w-4 h-4 text-teal-600" /> Add New Department
        </h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input required className="input-field" placeholder="Department name" value={newDept.name} onChange={(e) => setNewDept({ ...newDept, name: e.target.value })} />
          <input required className="input-field uppercase" placeholder="Code (e.g. PARKS)" value={newDept.code} onChange={(e) => setNewDept({ ...newDept, code: e.target.value })} />
          <input required type="email" className="input-field" placeholder="Email" value={newDept.contactEmail} onChange={(e) => setNewDept({ ...newDept, contactEmail: e.target.value })} />
          <input className="input-field" placeholder="Phone" value={newDept.contactPhone} onChange={(e) => setNewDept({ ...newDept, contactPhone: e.target.value })} />
        </div>
        <div className="flex gap-3">
          <input className="input-field flex-1" placeholder="Description of responsibilities..." value={newDept.description} onChange={(e) => setNewDept({ ...newDept, description: e.target.value })} />
          <button type="submit" className="btn-primary">Create Department</button>
        </div>
      </form>
    </div>
  );
}
