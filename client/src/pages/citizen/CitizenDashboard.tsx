import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ClipboardList, Clock, FilePlus2, MapPin, ArrowRight } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { api } from '../../services/api';
import { Complaint } from '../../types';
import { useAuth } from '../../context/AuthContext';
import {
  EmptyState,
  LoadingSpinner,
  PriorityBadge,
  RiskScorePill,
  SLAChip,
  StatCard,
  StatusBadge,
} from '../../components/ui/Badges';

export function CitizenDashboard() {
  const { user } = useAuth();
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/complaints?limit=50')
      .then((res) => setComplaints(res.data.data || []))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner label="Loading your civic reports..." />;

  const open = complaints.filter((c) => !['Resolved', 'Rejected'].includes(c.status)).length;
  const resolved = complaints.filter((c) => c.status === 'Resolved').length;
  const inProgress = complaints.filter((c) => c.status === 'In Progress').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Welcome, {user?.name}</h1>
          <p className="text-sm text-slate-500">
            Submit infrastructure issues, track department progress, and provide resolution feedback.
          </p>
        </div>
        <div className="flex gap-2.5">
          <Link to="/map" className="btn-secondary">
            <MapPin className="w-4 h-4" /> Explore Map
          </Link>
          <Link to="/citizen/report" className="btn-primary">
            <FilePlus2 className="w-4 h-4" /> Report an Issue
          </Link>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Submitted" value={complaints.length} icon={ClipboardList} accent="navy" />
        <StatCard label="Open Cases" value={open} icon={Clock} accent="blue" />
        <StatCard label="In Progress" value={inProgress} icon={MapPin} accent="amber" />
        <StatCard label="Resolved" value={resolved} icon={CheckCircle2} accent="emerald" />
      </div>

      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-base font-bold text-navy-900">Recent Complaints</h2>
          <Link to="/citizen/complaints" className="text-xs font-semibold text-teal-600 hover:text-teal-700 flex items-center gap-1">
            View all <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
        {complaints.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No issues reported yet"
              description="Help improve your ward by reporting potholes, dark streetlights, leaks, or drainage problems."
              action={
                <Link to="/citizen/report" className="btn-primary">
                  <FilePlus2 className="w-4 h-4" /> Report Your First Issue
                </Link>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 text-left">Tracking / Issue</th>
                  <th className="px-4 py-3 text-left">Department</th>
                  <th className="px-4 py-3 text-left">Priority / Risk</th>
                  <th className="px-4 py-3 text-left">Status</th>
                  <th className="px-4 py-3 text-left">SLA Target</th>
                  <th className="px-4 py-3 text-right">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {complaints.slice(0, 6).map((c) => (
                  <tr key={c._id} className="hover:bg-slate-50/80 transition">
                    <td className="px-4 py-3">
                      <Link to={`/complaints/${c._id}`} className="font-semibold text-navy-900 hover:text-teal-700 block">
                        {c.title}
                      </Link>
                      <span className="text-xs text-slate-500 font-mono">{c.trackingNumber} &bull; {c.ward}</span>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-700">
                      {c.departmentId?.name || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <PriorityBadge priority={c.priority} />
                        <RiskScorePill score={c.riskScore} />
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={c.status} />
                    </td>
                    <td className="px-4 py-3">
                      <SLAChip dueDate={c.slaDueDate} status={c.status} breached={c.slaBreached} />
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-slate-500 whitespace-nowrap">
                      {formatDistanceToNow(new Date(c.updatedAt), { addSuffix: true })}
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
