import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FilePlus2, Search } from 'lucide-react';
import { format } from 'date-fns';
import { api } from '../../services/api';
import { Complaint, COMPLAINT_STATUSES } from '../../types';
import {
  EmptyState,
  LoadingSpinner,
  PriorityBadge,
  RiskScorePill,
  SLAChip,
  StatusBadge,
} from '../../components/ui/Badges';

export function MyComplaintsPage() {
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');

  const load = () => {
    setLoading(true);
    const params = new URLSearchParams({ limit: '50' });
    if (statusFilter) params.set('status', statusFilter);
    if (search) params.set('search', search);
    api
      .get(`/complaints?${params.toString()}`)
      .then((res) => setComplaints(res.data.data || []))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [statusFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">My Complaints</h1>
          <p className="text-sm text-slate-500">
            Track status history, department assignment, SLA deadline, and submit post-resolution feedback.
          </p>
        </div>
        <Link to="/citizen/report" className="btn-primary">
          <FilePlus2 className="w-4 h-4" /> Report New Issue
        </Link>
      </div>

      <div className="card p-4 flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            className="input-field !pl-9"
            placeholder="Search by tracking ID, title, or ward..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && load()}
          />
        </div>
        <select
          className="input-field !w-auto min-w-[170px]"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All Statuses</option>
          {COMPLAINT_STATUSES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <button onClick={load} className="btn-secondary">Filter</button>
      </div>

      {loading ? (
        <LoadingSpinner />
      ) : complaints.length === 0 ? (
        <EmptyState
          title="No matching complaints"
          description="Try clearing your filters or submit a new civic issue."
        />
      ) : (
        <div className="grid gap-3">
          {complaints.map((c) => (
            <Link
              key={c._id}
              to={`/complaints/${c._id}`}
              className="card p-4 hover:border-teal-400 hover:shadow-md transition block"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className="text-xs font-mono font-semibold text-slate-500">
                      {c.trackingNumber}
                    </span>
                    <PriorityBadge priority={c.priority} />
                    <RiskScorePill score={c.riskScore} />
                    <StatusBadge status={c.status} />
                    {c.duplicateOf && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200">
                        Linked Duplicate
                      </span>
                    )}
                  </div>
                  <h3 className="text-base font-bold text-navy-900">{c.title}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {c.categoryId?.name} &bull; {c.departmentId?.name} &bull; {c.ward}
                  </p>
                </div>
                <div className="text-right shrink-0 space-y-1">
                  <SLAChip dueDate={c.slaDueDate} status={c.status} breached={c.slaBreached} />
                  <div className="text-[11px] text-slate-400">
                    Reported {format(new Date(c.createdAt), 'dd MMM yyyy')}
                  </div>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
