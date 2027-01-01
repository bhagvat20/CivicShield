import React, { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bell,
  Building2,
  ClipboardList,
  Clock,
  Database,
  FilePlus2,
  FileText,
  Home,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  Settings,
  Shield,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { formatDistanceToNow } from 'date-fns';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
}

export function AppLayout() {
  const { user, logout } = useAuth();
  const { notifications, unreadCount, connected, markAsRead, markAllAsRead, toasts, dismissToast } =
    useNotifications();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNavOpen] = useState(false);

  const navItems: NavItem[] = (() => {
    if (user?.role === 'admin') {
      return [
        { label: 'Global Dashboard', to: '/admin', icon: BarChart3, end: true },
        { label: 'All Complaints', to: '/admin/complaints', icon: ClipboardList },
        { label: 'Geo Intelligence', to: '/map', icon: MapPin },
        { label: 'SLA & Escalations', to: '/sla', icon: Clock },
        { label: 'Departments & Routing', to: '/admin/departments', icon: Building2 },
        { label: 'User Management', to: '/admin/users', icon: Users },
        { label: 'Citizen Feedback', to: '/feedback-analytics', icon: MessageSquare },
        { label: 'Audit Logs', to: '/admin/audit-logs', icon: FileText },
        { label: 'Database Explorer', to: '/admin/database', icon: Database },
        { label: 'System Settings', to: '/admin/settings', icon: Settings },
        { label: 'Notifications', to: '/notifications', icon: Bell },
      ];
    }
    if (user?.role === 'officer') {
      return [
        { label: 'Officer Dashboard', to: '/officer', icon: Activity, end: true },
        { label: 'Department Queue', to: '/officer/complaints', icon: ClipboardList },
        { label: 'Geo Intelligence', to: '/map', icon: MapPin },
        { label: 'SLA Monitoring', to: '/sla', icon: Clock },
        { label: 'Citizen Feedback', to: '/feedback-analytics', icon: MessageSquare },
        { label: 'Notifications', to: '/notifications', icon: Bell },
      ];
    }
    if (user?.role === 'field_worker') {
      return [
        { label: 'My Field Tasks', to: '/officer', icon: Activity, end: true },
        { label: 'Assigned Queue', to: '/officer/complaints', icon: ClipboardList },
        { label: 'Task Map', to: '/map', icon: MapPin },
        { label: 'Notifications', to: '/notifications', icon: Bell },
      ];
    }
    return [
      { label: 'Citizen Dashboard', to: '/citizen', icon: Home, end: true },
      { label: 'Report an Issue', to: '/citizen/report', icon: FilePlus2 },
      { label: 'My Complaints', to: '/citizen/complaints', icon: ClipboardList },
      { label: 'City Issues Map', to: '/map', icon: MapPin },
      { label: 'Notifications', to: '/notifications', icon: Bell },
    ];
  })();

  const roleLabel: Record<string, string> = {
    citizen: 'Citizen Portal',
    officer: 'Dept. Officer',
    field_worker: 'Field Worker',
    admin: 'Gov. Administrator',
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const deptName =
    user?.departmentId && typeof user.departmentId === 'object' ? user.departmentId.name : null;

  return (
    <div className="min-h-screen flex bg-[#F4F8F6]">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-navy-950/60 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Navy Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-navy-900 text-slate-100 flex flex-col transform transition-transform duration-200 lg:translate-x-0 lg:static lg:z-auto ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-1 w-full bg-gradient-to-r from-[#FF9933] via-white to-[#138808] shrink-0" />
        <div className="h-16 px-5 flex items-center justify-between border-b border-white/10 shrink-0">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-saffron-500/50 flex items-center justify-center">
              <Shield className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <div className="text-sm font-extrabold tracking-tight text-white leading-tight">
                Civic<span className="text-teal-400">Shield</span>
              </div>
              <div className="text-[10px] uppercase tracking-widest text-slate-400 leading-tight">
                GovTech Intel
              </div>
            </div>
          </Link>
          <button
            className="lg:hidden text-slate-400 hover:text-white"
            onClick={() => setSidebarOpen(false)}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition ${
                  isActive
                    ? 'bg-teal-600/20 text-teal-300 border border-teal-500/30'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white border border-transparent'
                }`
              }
            >
              <item.icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
              {item.to === '/notifications' && unreadCount > 0 && (
                <span className="ml-auto bg-teal-500 text-navy-950 text-[10px] font-bold px-1.5 py-0.5 rounded-full tabular-nums">
                  {unreadCount}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-white/10 shrink-0">
          <div className="rounded-lg bg-navy-800/90 p-3 mb-3">
            <div className="text-xs font-semibold text-white truncate">{user?.name}</div>
            <div className="text-[11px] text-teal-300 font-medium">
              {roleLabel[user?.role || 'citizen']}
            </div>
            {deptName && <div className="text-[10px] text-slate-400 mt-0.5 truncate">{deptName}</div>}
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-slate-300 hover:bg-white/10 hover:text-white transition"
          >
            <LogOut className="w-4 h-4" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main content area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between sticky top-0 z-30 shrink-0">
          <div className="flex items-center gap-3">
            <button
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden sm:flex items-center gap-2 text-xs font-medium text-slate-500">
              <span className="px-2 py-0.5 rounded bg-navy-900 text-white font-semibold uppercase tracking-wide text-[10px]">
                {roleLabel[user?.role || 'citizen']}
              </span>
              {deptName && <span className="text-slate-600">&bull; {deptName}</span>}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                connected ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
              }`}
              title="Real-time Socket.IO event stream status"
            >
              {connected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              {connected ? 'Live' : 'Reconnecting'}
            </div>

            {user?.role === 'citizen' && (
              <Link to="/citizen/report" className="btn-primary !py-1.5 !px-3 !text-xs">
                <FilePlus2 className="w-3.5 h-3.5" /> Report Issue
              </Link>
            )}

            <div className="relative">
              <button
                onClick={() => setNavOpen((v) => !v)}
                className="relative p-2 rounded-lg text-slate-600 hover:bg-slate-100 transition"
                aria-label="Notifications"
              >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setNavOpen(false)} />
                  <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl border border-slate-200 shadow-xl z-40 overflow-hidden">
                    <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                      <span className="text-sm font-bold text-slate-900">Notifications</span>
                      {unreadCount > 0 && (
                        <button
                          onClick={markAllAsRead}
                          className="text-xs font-semibold text-teal-600 hover:text-teal-700"
                        >
                          Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                      {notifications.length === 0 ? (
                        <div className="p-6 text-center text-xs text-slate-500">
                          No notifications yet.
                        </div>
                      ) : (
                        notifications.slice(0, 8).map((n) => {
                          const cid =
                            typeof n.complaintId === 'object' && n.complaintId
                              ? n.complaintId._id
                              : typeof n.complaintId === 'string'
                              ? n.complaintId
                              : null;
                          return (
                            <button
                              key={n._id}
                              onClick={async () => {
                                if (!n.isRead) await markAsRead(n._id);
                                setNavOpen(false);
                                if (cid) navigate(`/complaints/${cid}`);
                              }}
                              className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition ${
                                !n.isRead ? 'bg-teal-50/40' : ''
                              }`}
                            >
                              <div className="flex items-start gap-2">
                                {!n.isRead && (
                                  <span className="mt-1.5 w-2 h-2 rounded-full bg-teal-600 shrink-0" />
                                )}
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold text-slate-900 truncate">
                                    {n.title}
                                  </div>
                                  <div className="text-xs text-slate-600 line-clamp-2 mt-0.5">
                                    {n.message}
                                  </div>
                                  <div className="text-[10px] text-slate-400 mt-1">
                                    {formatDistanceToNow(new Date(n.createdAt), { addSuffix: true })}
                                  </div>
                                </div>
                              </div>
                            </button>
                          );
                        })
                      )}
                    </div>
                    <Link
                      to="/notifications"
                      onClick={() => setNavOpen(false)}
                      className="block text-center py-2.5 text-xs font-semibold text-teal-600 border-t border-slate-100 hover:bg-slate-50"
                    >
                      View all notifications
                    </Link>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>

      {/* Live Socket.IO Toasts */}
      <div className="fixed bottom-4 right-4 z-[60] space-y-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
        {toasts.map((t) => (
          <div
            key={t._id}
            className="pointer-events-auto bg-navy-900 text-white rounded-xl p-3.5 shadow-xl border border-teal-500/40 flex items-start gap-3"
          >
            <Bell className="w-4 h-4 text-teal-400 mt-0.5 shrink-0" />
            <div className="flex-1 min-w-0">
              <div className="text-xs font-bold text-white">{t.title}</div>
              <div className="text-xs text-slate-300 mt-0.5 line-clamp-2">{t.message}</div>
            </div>
            <button onClick={() => dismissToast(t._id)} className="text-slate-400 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
