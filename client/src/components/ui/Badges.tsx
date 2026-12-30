import React from 'react';
import { ComplaintStatus, PriorityLevel } from '../../types';
import { AlertTriangle, Clock, ShieldCheck } from 'lucide-react';

const STATUS_STYLES: Record<ComplaintStatus, string> = {
  Submitted: 'bg-slate-100 text-slate-700 border-slate-300',
  'Under Verification': 'bg-sky-50 text-sky-700 border-sky-200',
  Verified: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  Assigned: 'bg-blue-50 text-blue-700 border-blue-200',
  'In Progress': 'bg-amber-50 text-amber-800 border-amber-200',
  Resolved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Reopened: 'bg-rose-50 text-rose-700 border-rose-200',
  Rejected: 'bg-slate-200 text-slate-600 border-slate-300',
};

const PRIORITY_STYLES: Record<PriorityLevel, string> = {
  Critical: 'bg-red-600 text-white border-red-700',
  High: 'bg-orange-500 text-white border-orange-600',
  Medium: 'bg-amber-100 text-amber-800 border-amber-300',
  Low: 'bg-teal-50 text-teal-700 border-teal-200',
};

export function StatusBadge({ status }: { status: ComplaintStatus }) {
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border whitespace-nowrap ${
        STATUS_STYLES[status] || STATUS_STYLES.Submitted
      }`}
    >
      {status}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: PriorityLevel }) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border whitespace-nowrap ${
        PRIORITY_STYLES[priority] || PRIORITY_STYLES.Medium
      }`}
    >
      {priority === 'Critical' && <AlertTriangle className="w-3 h-3" />}
      {priority}
    </span>
  );
}

export function RiskScorePill({ score }: { score: number }) {
  const color =
    score >= 75
      ? 'bg-red-50 text-red-700 ring-red-200'
      : score >= 55
      ? 'bg-orange-50 text-orange-700 ring-orange-200'
      : score >= 35
      ? 'bg-amber-50 text-amber-700 ring-amber-200'
      : 'bg-teal-50 text-teal-700 ring-teal-200';
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold tabular-nums ring-1 ${color}`}>
      {score}/100
    </span>
  );
}

export function SLAChip({
  dueDate,
  status,
  breached,
}: {
  dueDate: string;
  status: ComplaintStatus;
  breached?: boolean;
}) {
  if (status === 'Resolved') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
        <ShieldCheck className="w-3.5 h-3.5" /> Closed
      </span>
    );
  }
  if (status === 'Rejected') {
    return <span className="text-xs text-slate-400">N/A</span>;
  }
  const diffMs = new Date(dueDate).getTime() - Date.now();
  const absHours = Math.abs(diffMs / 3600000);
  const label =
    absHours >= 24
      ? `${Math.floor(absHours / 24)}d ${Math.round(absHours % 24)}h`
      : `${absHours.toFixed(1)}h`;

  if (breached || diffMs <= 0) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 tabular-nums">
        <AlertTriangle className="w-3.5 h-3.5" /> Overdue {label}
      </span>
    );
  }
  if (absHours <= 12) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 tabular-nums">
        <Clock className="w-3.5 h-3.5" /> {label} left
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 tabular-nums">
      <Clock className="w-3.5 h-3.5" /> {label} left
    </span>
  );
}

export function StatCard({
  label,
  value,
  sublabel,
  icon: Icon,
  accent = 'teal',
}: {
  label: string;
  value: string | number;
  sublabel?: string;
  icon: React.ComponentType<{ className?: string }>;
  accent?: 'teal' | 'navy' | 'blue' | 'red' | 'amber' | 'emerald';
}) {
  const accentMap = {
    teal: 'bg-teal-50 text-teal-700',
    navy: 'bg-navy-900 text-teal-400',
    blue: 'bg-blue-50 text-blue-700',
    red: 'bg-red-50 text-red-600',
    amber: 'bg-amber-50 text-amber-700',
    emerald: 'bg-emerald-50 text-emerald-700',
  };
  return (
    <div className="card p-5 flex items-start justify-between gap-3 hover:shadow-md transition-shadow">
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
        <p className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">{value}</p>
        {sublabel && <p className="mt-1 text-xs text-slate-500 truncate">{sublabel}</p>}
      </div>
      <div className={`p-2.5 rounded-lg shrink-0 ${accentMap[accent]}`}>
        <Icon className="w-5 h-5" />
      </div>
    </div>
  );
}

export function LoadingSpinner({ label = 'Loading data...' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-slate-500 gap-3">
      <div className="w-8 h-8 border-2 border-teal-600 border-t-transparent rounded-full animate-spin" />
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="card p-10 text-center">
      <h3 className="text-base font-semibold text-slate-800">{title}</h3>
      <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
