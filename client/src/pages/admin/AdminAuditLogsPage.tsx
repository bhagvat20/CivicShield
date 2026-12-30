import React, { useEffect, useState } from 'react';
import { FileText } from 'lucide-react';
import { format } from 'date-fns';
import { api } from '../../services/api';
import { LoadingSpinner } from '../../components/ui/Badges';

interface AuditItem {
  _id: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  resourceType: string;
  resourceId: string;
  details: Record<string, unknown>;
  status: string;
  createdAt: string;
}

export function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<AuditItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionFilter, setActionFilter] = useState('');

  const load = async () => {
    setLoading(true);
    const params = actionFilter ? `?action=${encodeURIComponent(actionFilter)}&limit=60` : '?limit=60';
    try {
      const res = await api.get(`/admin/audit-logs${params}`);
      setLogs(res.data.data || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-900 flex items-center gap-2">
            <FileText className="w-6 h-6 text-teal-600" /> Governance &amp; Security Audit Logs
          </h1>
          <p className="text-sm text-slate-500">
            Immutable operational log of logins, mutations, escalations, evidence verifications, and settings updates.
          </p>
        </div>
        <div className="flex gap-2">
          <input
            className="input-field !py-1.5 !w-56"
            placeholder="Filter by action..."
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && load()}
          />
          <button onClick={load} className="btn-secondary !py-1.5">Apply</button>
        </div>
      </div>

      <div className="card overflow-hidden">
        {loading ? (
          <LoadingSpinner />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 text-left">Timestamp</th>
                  <th className="px-4 py-3 text-left">Actor</th>
                  <th className="px-4 py-3 text-left">Action</th>
                  <th className="px-4 py-3 text-left">Resource</th>
                  <th className="px-4 py-3 text-left">Details</th>
                  <th className="px-4 py-3 text-left">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((l) => (
                  <tr key={l._id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 whitespace-nowrap font-mono text-slate-500">
                      {format(new Date(l.createdAt), 'dd MMM HH:mm:ss')}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-navy-900">{l.actorEmail}</div>
                      <div className="text-[10px] uppercase text-slate-400">{l.actorRole}</div>
                    </td>
                    <td className="px-4 py-2.5 font-mono font-bold text-teal-700">{l.action}</td>
                    <td className="px-4 py-2.5 text-slate-700">{l.resourceType}</td>
                    <td className="px-4 py-2.5 font-mono text-[10px] text-slate-500 max-w-xs truncate">
                      {JSON.stringify(l.details)}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                          l.status === 'success' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {l.status}
                      </span>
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
