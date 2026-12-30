import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { useNotifications } from '../context/NotificationContext';
import { EmptyState } from '../components/ui/Badges';

export function NotificationsPage() {
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications();
  const navigate = useNavigate();

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Notifications</h1>
          <p className="text-sm text-slate-500">
            Real-time status updates, assignments, escalations, and feedback alerts.
          </p>
        </div>
        {unreadCount > 0 && (
          <button onClick={markAllAsRead} className="btn-secondary">
            <CheckCheck className="w-4 h-4" /> Mark all {unreadCount} read
          </button>
        )}
      </div>

      {notifications.length === 0 ? (
        <EmptyState
          title="No notifications yet"
          description="Updates for your complaints, assignments, and SLA alerts will appear here in real time."
        />
      ) : (
        <div className="card divide-y divide-slate-100 overflow-hidden">
          {notifications.map((n) => {
            const cid =
              typeof n.complaintId === 'object' && n.complaintId
                ? n.complaintId._id
                : typeof n.complaintId === 'string'
                ? n.complaintId
                : null;
            return (
              <div
                key={n._id}
                onClick={async () => {
                  if (!n.isRead) await markAsRead(n._id);
                  if (cid) navigate(`/complaints/${cid}`);
                }}
                className={`p-4 flex items-start gap-3.5 cursor-pointer hover:bg-slate-50 transition ${
                  !n.isRead ? 'bg-teal-50/40' : ''
                }`}
              >
                <div
                  className={`p-2 rounded-lg shrink-0 ${
                    n.type === 'escalation' || n.type === 'sla_warning'
                      ? 'bg-red-50 text-red-600'
                      : n.type === 'resolution'
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-teal-50 text-teal-700'
                  }`}
                >
                  <Bell className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900">{n.title}</span>
                    <span className="text-xs text-slate-400 whitespace-nowrap">
                      {formatDistanceToNow(new Date(n.createdAt), { addSuffix: true })}
                    </span>
                  </div>
                  <p className="text-sm text-slate-600 mt-0.5">{n.message}</p>
                  <div className="mt-1.5 flex items-center gap-2 text-[11px] font-medium uppercase tracking-wide text-slate-400">
                    <span>{n.type.replace('_', ' ')}</span>
                    {!n.isRead && (
                      <span className="px-1.5 py-0.5 rounded bg-teal-600 text-white text-[10px]">
                        New
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
