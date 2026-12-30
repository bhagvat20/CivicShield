import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Clock, RefreshCw, ShieldAlert } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { api } from '../../services/api';
import { Complaint, EscalationItem, SLAConfig } from '../../types';
import {
  LoadingSpinner,
  PriorityBadge,
  StatCard,
  StatusBadge,
} from '../../components/ui/Badges';

export function SLAMonitorPage() {
  const [items, setItems] = useState<Complaint[]>([]);
  const [escalations, setEscalations] = useState<EscalationItem[]>([]);
  const [configs, setConfigs] = useState<SLAConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [scanMsg, setScanMsg] = useState('');
  const [scanning, setScanning] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [mRes, eRes, cRes] = await Promise.all([
        api.get('/sla/monitor'),
        api.get('/sla/escalations'),
        api.get('/sla/configs'),
      ]);
      setItems(mRes.data.data || []);
      setEscalations(eRes.data.data || []);
      setConfigs(cRes.data.data || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const triggerScan = async () => {
    setScanning(true);
    setScanMsg('');
    try {
      const res = await api.post('/sla/scan');
      const s = res.data.data;
      setScanMsg(
        `Scan complete: ${s.scanned} active checked • ${s.newlyBreached} newly breached • ${s.warningsTriggered} warning(s) • ${s.escalationsCreated} escalation(s) created.`
      );
      await load();
    } finally {
      setScanning(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading SLA telemetry..." />;

  const breached = items.filter((i) => i.slaState === 'breached').length;
  const atRisk = items.filter((i) => i.slaState === 'at_risk').length;
  const onTrack = items.filter((i) => i.slaState === 'on_track').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">SLA Monitoring &amp; Escalation Center</h1>
          <p className="text-sm text-slate-500">
            Configurable deadline enforcement monitored continuously by node-cron background jobs.
          </p>
        </div>
        <button onClick={triggerScan} disabled={scanning} className="btn-navy">
          <RefreshCw className={`w-4 h-4 ${scanning ? 'animate-spin' : ''}`} />
          {scanning ? 'Running SLA Scan...' : 'Run SLA Scan Now'}
        </button>
      </div>

      {scanMsg && (
        <div className="rounded-lg bg-teal-50 border border-teal-200 px-4 py-2.5 text-sm text-teal-800">
          {scanMsg}
        </div>
      )}

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Breached SLA" value={breached} icon={AlertTriangle} accent="red" />
        <StatCard label="At Risk (>75%)" value={atRisk} icon={Clock} accent="amber" />
        <StatCard label="On Track" value={onTrack} icon={CheckCircle2} accent="emerald" />
        <StatCard label="Escalation Events" value={escalations.length} icon={ShieldAlert} accent="navy" />
      </div>

      {/* SLA Targets Summary */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {configs.map((cfg) => (
          <div key={cfg._id} className="card p-4">
            <div className="flex items-center justify-between">
              <PriorityBadge priority={cfg.priority} />
              <span className="text-lg font-extrabold text-navy-900 tabular-nums">
                {cfg.targetHours >= 24 ? `${cfg.targetHours / 24}d` : `${cfg.targetHours}h`}
              </span>
            </div>
            <div className="text-xs text-slate-500 mt-2">
              Warning at {cfg.warningThresholdPercent}% &bull; {cfg.escalationRules.length} escalation rule(s)
            </div>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 card overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 font-bold text-navy-900 text-sm">
            Active SLA Watchlist ({items.length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5 text-left">Issue</th>
                  <th className="px-4 py-2.5 text-left">Priority</th>
                  <th className="px-4 py-2.5 text-left">Status</th>
                  <th className="px-4 py-2.5 text-left">Elapsed</th>
                  <th className="px-4 py-2.5 text-right">Remaining</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((c) => (
                  <tr key={c._id} className={c.slaState === 'breached' ? 'bg-red-50/40' : 'hover:bg-slate-50'}>
                    <td className="px-4 py-2.5">
                      <Link to={`/complaints/${c._id}`} className="font-semibold text-navy-900 hover:text-teal-700 text-xs block">
                        {c.title}
                      </Link>
                      <span className="text-[11px] text-slate-500 font-mono">
                        {c.trackingNumber} &bull; {c.departmentId?.code}
                      </span>
                    </td>
                    <td className="px-4 py-2.5"><PriorityBadge priority={c.priority} /></td>
                    <td className="px-4 py-2.5"><StatusBadge status={c.status} /></td>
                    <td className="px-4 py-2.5 w-32">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 bg-slate-200 rounded-full h-1.5 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              c.slaState === 'breached'
                                ? 'bg-red-600'
                                : c.slaState === 'at_risk'
                                ? 'bg-amber-500'
                                : 'bg-teal-600'
                            }`}
                            style={{ width: `${Math.min(100, c.percentElapsed || 0)}%` }}
                          />
                        </div>
                        <span className="text-[11px] font-semibold tabular-nums">{c.percentElapsed}%</span>
                      </div>
                    </td>
                    <td className={`px-4 py-2.5 text-right text-xs font-bold tabular-nums ${
                      (c.remainingHours || 0) <= 0 ? 'text-red-600' : 'text-slate-700'
                    }`}>
                      {(c.remainingHours || 0) <= 0
                        ? `${Math.abs(c.remainingHours || 0)}h overdue`
                        : `${c.remainingHours}h left`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-4 card p-4 space-y-3">
          <h2 className="text-sm font-bold text-navy-900">Escalation History</h2>
          <div className="space-y-2.5 max-h-[500px] overflow-y-auto">
            {escalations.map((e) => (
              <div key={e._id} className="rounded-lg bg-red-50/70 border border-red-200 p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-red-800">Level {e.level} &bull; {e.departmentId?.code}</span>
                  <span className="text-[10px] uppercase font-semibold text-red-600">{e.triggeredBy}</span>
                </div>
                <div className="font-semibold text-slate-800 mt-1">{e.ruleLabel}</div>
                <div className="text-slate-600 mt-0.5">{e.reason}</div>
                {e.complaintId && (
                  <Link to={`/complaints/${e.complaintId._id}`} className="inline-block mt-1 font-mono text-[11px] font-bold text-teal-700 hover:underline">
                    {e.complaintId.trackingNumber} &rarr;
                  </Link>
                )}
                <div className="text-[10px] text-slate-400 mt-1">
                  {formatDistanceToNow(new Date(e.createdAt), { addSuffix: true })}
                </div>
              </div>
            ))}
            {escalations.length === 0 && (
              <p className="text-xs text-slate-500 py-4 text-center">No escalation events recorded.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
