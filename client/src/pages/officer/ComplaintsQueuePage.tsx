import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Search } from 'lucide-react';
import { api } from '../../services/api';
import {
  CategoryRef,
  Complaint,
  COMPLAINT_STATUSES,
  DepartmentRef,
  WARDS,
} from '../../types';
import { useAuth } from '../../context/AuthContext';
import {
  LoadingSpinner,
  PriorityBadge,
  RiskScorePill,
  SLAChip,
  StatusBadge,
} from '../../components/ui/Badges';

export function ComplaintsQueuePage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const isWorker = user?.role === 'field_worker';

  const [items, setItems] = useState<Complaint[]>([]);
  const [categories, setCategories] = useState<CategoryRef[]>([]);
  const [departments, setDepartments] = useState<DepartmentRef[]>([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1 });

  const [filters, setFilters] = useState({
    search: '',
    status: '',
    priority: '',
    categoryId: '',
    departmentId: '',
    ward: '',
    slaBreached: false,
    sort: 'risk_desc',
    page: 1,
  });

  useEffect(() => {
    api.get('/categories').then((r) => setCategories(r.data.data || []));
    if (isAdmin) api.get('/departments').then((r) => setDepartments(r.data.data || []));
  }, [isAdmin]);

  const load = async () => {
    setLoading(true);
    const params = new URLSearchParams({
      limit: '20',
      page: String(filters.page),
      sort: filters.sort,
    });
    if (filters.search) params.set('search', filters.search);
    if (filters.status) params.set('status', filters.status);
    if (filters.priority) params.set('priority', filters.priority);
    if (filters.categoryId) params.set('categoryId', filters.categoryId);
    if (filters.departmentId) params.set('departmentId', filters.departmentId);
    if (filters.ward) params.set('ward', filters.ward);
    if (filters.slaBreached) params.set('slaBreached', 'true');

    try {
      const res = await api.get(`/complaints?${params.toString()}`);
      setItems(res.data.data || []);
      setPagination(res.data.pagination || { page: 1, total: 0, totalPages: 1 });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [filters.status, filters.priority, filters.categoryId, filters.departmentId, filters.ward, filters.slaBreached, filters.sort, filters.page]);

  const handleExportCsv = async () => {
    const res = await api.get('/analytics/export', { responseType: 'blob' });
    const url = URL.createObjectURL(new Blob([res.data], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'civicshield-complaints-report.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">
            {isAdmin ? 'Global Complaint Operations' : isWorker ? 'Assigned Field Tasks' : 'Department Complaint Queue'}
          </h1>
          <p className="text-sm text-slate-500">
            {pagination.total} complaint(s) matching current filters.
          </p>
        </div>
        {!isWorker && (
          <button onClick={handleExportCsv} className="btn-secondary">
            <Download className="w-4 h-4" /> Export CSV Report
          </button>
        )}
      </div>

      <div className="card p-4 space-y-3">
        <div className="flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              className="input-field !pl-9"
              placeholder="Search tracking #, title, address, ward..."
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
              onKeyDown={(e) => e.key === 'Enter' && load()}
            />
          </div>
          <button onClick={load} className="btn-navy !py-2">Search</button>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <select
            className="input-field !py-1.5"
            value={filters.status}
            onChange={(e) => setFilters({ ...filters, status: e.target.value, page: 1 })}
          >
            <option value="">All Statuses</option>
            {COMPLAINT_STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <select
            className="input-field !py-1.5"
            value={filters.priority}
            onChange={(e) => setFilters({ ...filters, priority: e.target.value, page: 1 })}
          >
            <option value="">All Priorities</option>
            <option value="Critical">Critical</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>
          <select
            className="input-field !py-1.5"
            value={filters.categoryId}
            onChange={(e) => setFilters({ ...filters, categoryId: e.target.value, page: 1 })}
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c._id} value={c._id}>{c.name}</option>
            ))}
          </select>
          {isAdmin && (
            <select
              className="input-field !py-1.5"
              value={filters.departmentId}
              onChange={(e) => setFilters({ ...filters, departmentId: e.target.value, page: 1 })}
            >
              <option value="">All Departments</option>
              {departments.map((d) => (
                <option key={d._id} value={d._id}>{d.name}</option>
              ))}
            </select>
          )}
          <select
            className="input-field !py-1.5"
            value={filters.ward}
            onChange={(e) => setFilters({ ...filters, ward: e.target.value, page: 1 })}
          >
            <option value="">All Wards</option>
            {WARDS.map((w) => (
              <option key={w} value={w}>{w}</option>
            ))}
          </select>
          <select
            className="input-field !py-1.5"
            value={filters.sort}
            onChange={(e) => setFilters({ ...filters, sort: e.target.value })}
          >
            <option value="risk_desc">Sort: Highest Risk</option>
            <option value="newest">Sort: Newest First</option>
            <option value="sla_asc">Sort: SLA Due Soonest</option>
            <option value="oldest">Sort: Oldest First</option>
          </select>
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-semibold text-red-700 cursor-pointer">
          <input
            type="checkbox"
            checked={filters.slaBreached}
            onChange={(e) => setFilters({ ...filters, slaBreached: e.target.checked, page: 1 })}
          />
          Show SLA-breached active issues only
        </label>
      </div>

      <div className="card overflow-hidden">
        {loading ? (
          <LoadingSpinner />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 text-left">Tracking / Title</th>
                  <th className="px-4 py-3 text-left">Category / Dept</th>
                  <th className="px-4 py-3 text-left">Priority / Risk</th>
                  <th className="px-4 py-3 text-left">Status</th>
                  <th className="px-4 py-3 text-left">Field Worker</th>
                  <th className="px-4 py-3 text-left">SLA Target</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((c) => (
                  <tr key={c._id} className="hover:bg-slate-50 transition">
                    <td className="px-4 py-3 max-w-xs">
                      <Link to={`/complaints/${c._id}`} className="font-semibold text-navy-900 hover:text-teal-700 block truncate">
                        {c.title}
                      </Link>
                      <span className="text-xs font-mono text-slate-500">
                        {c.trackingNumber} &bull; {c.ward}
                        {c.duplicateOf ? ' • DUPLICATE' : ''}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="font-medium text-slate-800">{c.categoryId?.name}</div>
                      <div className="text-slate-500">{c.departmentId?.code}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <PriorityBadge priority={c.priority} />
                        <RiskScorePill score={c.riskScore} />
                      </div>
                    </td>
                    <td className="px-4 py-3"><StatusBadge status={c.status} /></td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      {c.assignedWorkerId?.name || <span className="text-slate-400">—</span>}
                    </td>
                    <td className="px-4 py-3">
                      <SLAChip dueDate={c.slaDueDate} status={c.status} breached={c.slaBreached} />
                    </td>
                  </tr>
                ))}
                {items.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center text-sm text-slate-500">
                      No complaints found matching the selected filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {pagination.totalPages > 1 && (
          <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">
              Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
            </span>
            <div className="flex gap-2">
              <button
                disabled={pagination.page <= 1}
                onClick={() => setFilters({ ...filters, page: filters.page - 1 })}
                className="btn-secondary !py-1 !px-3 !text-xs"
              >
                Prev
              </button>
              <button
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => setFilters({ ...filters, page: filters.page + 1 })}
                className="btn-secondary !py-1 !px-3 !text-xs"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
