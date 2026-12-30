import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Building2,
  ClipboardList,
  Info,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../../services/api';
import { LoadingSpinner, StatCard } from '../../components/ui/Badges';

interface OverviewData {
  kpis: Record<string, number>;
  byStatus: Array<{ status: string; count: number }>;
  byPriority: Array<{ priority: string; count: number }>;
  byCategory: Array<{ name: string; count: number; avgRisk: number; color: string }>;
  byDepartment: Array<{
    departmentId: string;
    name: string;
    code: string;
    total: number;
    open: number;
    resolved: number;
    breached: number;
    avgRisk: number;
  }>;
  byWard: Array<{ ward: string; total: number; open: number; critical: number; avgRisk: number }>;
}

interface TrendsData {
  isIllustrative: boolean;
  disclaimer: string;
  slopePerWeek: number;
  timeline: Array<{ label: string; actual: number | null; projected: number | null }>;
  repeatProneWards: Array<{ ward: string; total: number; recurrenceScore: number; avgRisk: number }>;
  categoryTrends: Array<{ name: string; recent30d: number; prior30d: number; changePercent: number }>;
  departmentBacklogs: Array<{
    name: string;
    openBacklog: number;
    overdue: number;
    backlogRiskLevel: string;
  }>;
}

export function AdminDashboard() {
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [trends, setTrends] = useState<TrendsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([api.get('/analytics/overview'), api.get('/analytics/trends')])
      .then(([ovRes, trRes]) => {
        setOverview(ovRes.data.data);
        setTrends(trRes.data.data);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading || !overview) return <LoadingSpinner label="Loading municipal command center..." />;

  const k = overview.kpis;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Global Municipal Command Center</h1>
          <p className="text-sm text-slate-500">
            Cross-department infrastructure risk telemetry, SLA compliance, and statistical trend projections.
          </p>
        </div>
        <div className="flex gap-2">
          <Link to="/map" className="btn-secondary">Geo Intelligence</Link>
          <Link to="/admin/settings" className="btn-navy">Configure Engine</Link>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Complaints"
          value={k.totalComplaints}
          sublabel={`${k.openComplaints} open • ${k.resolvedComplaints} resolved`}
          icon={ClipboardList}
          accent="navy"
        />
        <StatCard
          label="Critical Active"
          value={k.criticalActive}
          sublabel={`Avg risk score ${k.avgRiskScore}/100`}
          icon={AlertTriangle}
          accent="red"
        />
        <StatCard
          label="SLA Compliance"
          value={`${k.slaComplianceRate}%`}
          sublabel={`${k.slaBreachedActive} breached • ${k.totalEscalations} escalations`}
          icon={ShieldAlert}
          accent="amber"
        />
        <StatCard
          label="Avg Resolution Time"
          value={`${k.avgResolutionHours}h`}
          sublabel={`Satisfaction ${k.avgFeedbackRating || '—'}/5 (${k.feedbackCount})`}
          icon={Activity}
          accent="teal"
        />
      </div>

      {/* Department Performance & Status Charts */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="card p-5">
          <h2 className="text-sm font-bold text-navy-900 mb-3 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-teal-600" /> Department Workload &amp; SLA Breaches
          </h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={overview.byDepartment}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="code" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="open" name="Open" fill="#0B1F3A" radius={[4, 4, 0, 0]} />
                <Bar dataKey="resolved" name="Resolved" fill="#0D9488" radius={[4, 4, 0, 0]} />
                <Bar dataKey="breached" name="SLA Breached" fill="#DC2626" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-5">
          <h2 className="text-sm font-bold text-navy-900 mb-3">Category Volume &amp; Avg Risk</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={overview.byCategory} layout="vertical" margin={{ left: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis dataKey="name" type="category" width={135} tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="avgRisk" name="Avg Risk Score" fill="#2563EB" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Predictive Trend Projection (explicitly labeled illustrative!) */}
      {trends && (
        <div className="card p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-navy-900 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-teal-600" />
                Weekly Volume &amp; 4-Week Statistical Projection
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Linear regression slope: <strong>{trends.slopePerWeek} complaints/week</strong>
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800">
              <Info className="w-3.5 h-3.5" /> Illustrative Statistical Projection
            </span>
          </div>

          <div className="rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-2 text-xs text-slate-600">
            {trends.disclaimer}
          </div>

          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trends.timeline}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line type="monotone" dataKey="actual" name="Actual Reports" stroke="#0B1F3A" strokeWidth={2.5} dot={{ r: 4 }} />
                <Line
                  type="monotone"
                  dataKey="projected"
                  name="Projected (Illustrative)"
                  stroke="#0D9488"
                  strokeWidth={2.5}
                  strokeDasharray="6 4"
                  dot={{ r: 4 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="grid md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-2">
                Repeat-Prone Wards (Recurrence Index)
              </h3>
              <div className="space-y-1.5">
                {trends.repeatProneWards.map((w) => (
                  <div key={w.ward} className="flex items-center justify-between text-xs p-2 rounded bg-slate-50">
                    <span className="font-semibold text-navy-900">{w.ward}</span>
                    <span className="tabular-nums text-slate-600">
                      {w.total} reports &bull; Risk {w.avgRisk} &bull;{' '}
                      <strong className="text-red-600">Idx {w.recurrenceScore}</strong>
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-2">
                Department Backlog Watch
              </h3>
              <div className="space-y-1.5">
                {trends.departmentBacklogs.map((d) => (
                  <div key={d.name} className="flex items-center justify-between text-xs p-2 rounded bg-slate-50">
                    <span className="font-semibold text-navy-900 truncate mr-2">{d.name}</span>
                    <span className="flex items-center gap-2 shrink-0">
                      <span className="tabular-nums text-slate-600">{d.openBacklog} open ({d.overdue} overdue)</span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          d.backlogRiskLevel === 'High'
                            ? 'bg-red-100 text-red-700'
                            : d.backlogRiskLevel === 'Elevated'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {d.backlogRiskLevel}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
