import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageSquare, RotateCcw, Star } from 'lucide-react';
import { format } from 'date-fns';
import { api } from '../../services/api';
import { FeedbackItem } from '../../types';
import { LoadingSpinner, StatCard } from '../../components/ui/Badges';

export function FeedbackAnalyticsPage() {
  const [items, setItems] = useState<FeedbackItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/analytics/feedback')
      .then((r) => setItems(r.data.data || []))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner />;

  const avg = (fn: (f: FeedbackItem) => number) =>
    items.length ? (items.reduce((a, b) => a + fn(b), 0) / items.length).toFixed(2) : '—';
  const reopenedCount = items.filter((i) => i.reopened).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">Citizen Feedback Analytics</h1>
        <p className="text-sm text-slate-500">
          Post-resolution satisfaction ratings, timeliness scores, and reopened issue tracking.
        </p>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Overall Rating" value={`${avg((f) => f.rating)}/5`} icon={Star} accent="amber" />
        <StatCard label="Timeliness" value={`${avg((f) => f.timelinessRating)}/5`} icon={Star} accent="teal" />
        <StatCard label="Work Quality" value={`${avg((f) => f.qualityRating)}/5`} icon={MessageSquare} accent="emerald" />
        <StatCard label="Reopened via Feedback" value={reopenedCount} icon={RotateCcw} accent="red" />
      </div>

      <div className="card divide-y divide-slate-100">
        {items.map((f) => (
          <div key={f._id} className="p-4 flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-bold text-amber-600">{'★'.repeat(f.rating)}{'☆'.repeat(5 - f.rating)}</span>
                <span className="font-semibold text-navy-900">{f.citizenId?.name || 'Citizen'}</span>
                <span className="text-slate-400">&bull; {f.departmentId?.name}</span>
                {f.reopened && (
                  <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-700 font-semibold text-[10px]">
                    REOPENED
                  </span>
                )}
              </div>
              {f.comment && <p className="text-sm text-slate-700">{f.comment}</p>}
              {f.reopenReason && <p className="text-xs text-rose-700">Reopen reason: {f.reopenReason}</p>}
              {f.complaintId && (
                <Link to={`/complaints/${f.complaintId._id}`} className="text-xs font-mono font-semibold text-teal-600 hover:underline">
                  {f.complaintId.trackingNumber} — {f.complaintId.title}
                </Link>
              )}
            </div>
            <div className="text-right text-xs text-slate-500">
              <div>Timeliness: {f.timelinessRating}/5 &bull; Quality: {f.qualityRating}/5</div>
              <div className="text-slate-400 mt-0.5">{format(new Date(f.createdAt), 'dd MMM yyyy')}</div>
            </div>
          </div>
        ))}
        {items.length === 0 && (
          <div className="p-10 text-center text-sm text-slate-500">No feedback submitted yet.</div>
        )}
      </div>
    </div>
  );
}
