import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Clock,
  ShieldAlert,
  ArrowRight,
  MapPin,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { Complaint } from '../../types';
import {
  LoadingSpinner,
  PriorityBadge,
  RiskScorePill,
  SLAChip,
  StatCard,
  StatusBadge,
} from '../../components/ui/Badges';

const COLORS = ['#0A2E22', '#059669', '#2563EB', '#D97706', '#EA580C', '#DC2626', '#7C3AED'];

export function OfficerDashboard() {
  const { user } = useAuth();
  const isWorker = user?.role === 'field_worker';
  const [overview, setOverview] = useState<{
    kpis: Record<string, number>;
    byStatus: Array<{ status: string; count: number }>;
    byCategory: Array<{ name: string; count: number; color: string; avgRisk: number }>;
  } | null>(null);
  const [queue, setQueue] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      isWorker ? Promise.resolve({ data: { data: null } }) : api.get('/analytics/overview'),
      api.get('/complaints?limit=12&sort=risk_desc'),
    ])
      .then(([ovRes, qRes]) => {
        setOverview(ovRes.data.data);
        setQueue(qRes.data.data || []);
      })
      .finally(() => setLoading(false));
  }, [isWorker]);

  if (loading) return <LoadingSpinner label="Loading operations console..." />;

  const kpis = overview?.kpis;
  const openTasks = queue.filter((c) => !['Resolved', 'Rejected'].includes(c.status));
  const resolvedTasks = queue.filter((c) => c.status === 'Resolved');
  const criticalTasks = openTasks.filter((c) => c.priority === 'Critical');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">
            {isWorker ? 'Field Worker Task Console' : 'Department Officer Dashboard'}
          </h1>
          <p className="text-sm text-slate-500">
            {isWorker
              ? 'View assigned complaints, navigate locations, update status, and upload before/after evidence.'
              : 'Verify incoming issues, link duplicates, dispatch field workers, and maintain SLA compliance.'}
          </p>
        </div>
        <div className="flex gap-2">
          <Link to="/map" className="btn-secondary">
            <MapPin className="w-4 h-4" /> Map View
          </Link>
          <Link to="/officer/complaints" className="btn-primary">
            <ClipboardList className="w-4 h-4" /> Full Queue
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      {isWorker ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="Assigned Active" value={openTasks.length} icon={ClipboardList} accent="navy" />
          <StatCard label="Critical Priority" value={criticalTasks.length} icon={AlertTriangle} accent="red" />
          <StatCard
            label="In Progress"
            value={openTasks.filter((c) => c.status === 'In Progress').length}
            icon={Clock}
            accent="amber"
          />
          <StatCard label="Completed" value={resolvedTasks.length} icon={CheckCircle2} accent="emerald" />
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            label="Department Open"
            value={kpis?.openComplaints ?? 0}
            sublabel={`${kpis?.totalComplaints ?? 0} total cases`}
            icon={ClipboardList}
            accent="navy"
          />
          <StatCard
            label="Critical Active"
            value={kpis?.criticalActive ?? 0}
            sublabel={`Avg risk ${kpis?.avgRiskScore ?? 0}/100`}
            icon={AlertTriangle}
            accent="red"
          />
          <StatCard
            label="SLA Breached"
            value={kpis?.slaBreachedActive ?? 0}
            sublabel={`${kpis?.slaComplianceRate ?? 100}% compliant`}
            icon={ShieldAlert}
            accent="amber"
          />
          <StatCard
            label="Avg Rating"
            value={kpis?.avgFeedbackRating ? `${kpis.avgFeedbackRating}/5` : '—'}
            sublabel={`${kpis?.feedbackCount ?? 0} citizen reviews`}
            icon={CheckCircle2}
            accent="emerald"
          />
        </div>
      )}

      {/* Charts for officers */}
      {!isWorker && overview && (
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="card p-5">
            <h2 className="text-sm font-bold text-navy-900 mb-3">Complaints by Status</h2>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={overview.byStatus}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="status" tick={{ fontSize: 10 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#059669" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="card p-5">
            <h2 className="text-sm font-bold text-navy-900 mb-3">Volume by Issue Category</h2>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={overview.byCategory}
                    dataKey="count"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={80}
                    label
                  >
                    {overview.byCategory.map((entry, idx) => (
                      <Cell key={entry.name} fill={entry.color || COLORS[idx % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Priority Queue */}
      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-base font-bold text-navy-900">
            {isWorker ? 'Assigned Field Tasks (Highest Risk First)' : 'High-Priority Department Queue'}
          </h2>
          <Link to="/officer/complaints" className="text-xs font-semibold text-teal-600 hover:text-teal-700 inline-flex items-center gap-1">
            View all <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 text-left">Tracking / Issue</th>
                <th className="px-4 py-3 text-left">Priority / Risk</th>
                <th className="px-4 py-3 text-left">Status</th>
                <th className="px-4 py-3 text-left">Worker</th>
                <th className="px-4 py-3 text-left">SLA</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {queue.slice(0, 8).map((c) => (
                <tr key={c._id} className="hover:bg-slate-50 transition">
                  <td className="px-4 py-3">
                    <Link to={`/complaints/${c._id}`} className="font-semibold text-navy-900 hover:text-teal-700 block">
                      {c.title}
                    </Link>
                    <span className="text-xs text-slate-500 font-mono">
                      {c.trackingNumber} &bull; {c.ward}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      <PriorityBadge priority={c.priority} />
                      <RiskScorePill score={c.riskScore} />
                    </div>
                  </td>
                  <td className="px-4 py-3"><StatusBadge status={c.status} /></td>
                  <td className="px-4 py-3 text-xs text-slate-700">
                    {c.assignedWorkerId?.name || <span className="text-amber-600 font-semibold">Unassigned</span>}
                  </td>
                  <td className="px-4 py-3">
                    <SLAChip dueDate={c.slaDueDate} status={c.status} breached={c.slaBreached} />
                  </td>
                </tr>
              ))}
              {queue.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-sm text-slate-500">
                    No complaints currently assigned in your scope.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
