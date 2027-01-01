import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth, getHomePathForRole } from './context/AuthContext';
import { UserRole } from './types';
import { AppLayout } from './components/layout/AppLayout';
import { LoadingSpinner } from './components/ui/Badges';

import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { ComplaintDetailPage } from './pages/ComplaintDetailPage';
import { GeoIntelligencePage } from './pages/GeoIntelligencePage';

import { CitizenDashboard } from './pages/citizen/CitizenDashboard';
import { ReportIssuePage } from './pages/citizen/ReportIssuePage';
import { MyComplaintsPage } from './pages/citizen/MyComplaintsPage';

import { OfficerDashboard } from './pages/officer/OfficerDashboard';
import { ComplaintsQueuePage } from './pages/officer/ComplaintsQueuePage';
import { SLAMonitorPage } from './pages/officer/SLAMonitorPage';
import { FeedbackAnalyticsPage } from './pages/officer/FeedbackAnalyticsPage';

import { AdminDashboard } from './pages/admin/AdminDashboard';
import { AdminDepartmentsPage } from './pages/admin/AdminDepartmentsPage';
import { AdminUsersPage } from './pages/admin/AdminUsersPage';
import { AdminSettingsPage } from './pages/admin/AdminSettingsPage';
import { AdminAuditLogsPage } from './pages/admin/AdminAuditLogsPage';
import { AdminDatabasePage } from './pages/admin/AdminDatabasePage';

function ProtectedRoute({
  children,
  roles,
}: {
  children: React.ReactNode;
  roles?: UserRole[];
}) {
  const { user, loading } = useAuth();
  if (loading) return <LoadingSpinner label="Verifying session..." />;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) {
    return <Navigate to={getHomePathForRole(user.role)} replace />;
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <Routes>
      {/* Public */}
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      {/* Authenticated Shell */}
      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        {/* Shared */}
        <Route path="/complaints/:id" element={<ComplaintDetailPage />} />
        <Route path="/map" element={<GeoIntelligencePage />} />
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route
          path="/sla"
          element={
            <ProtectedRoute roles={['officer', 'admin']}>
              <SLAMonitorPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/feedback-analytics"
          element={
            <ProtectedRoute roles={['officer', 'admin']}>
              <FeedbackAnalyticsPage />
            </ProtectedRoute>
          }
        />

        {/* Citizen */}
        <Route
          path="/citizen"
          element={
            <ProtectedRoute roles={['citizen', 'admin']}>
              <CitizenDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/citizen/report"
          element={
            <ProtectedRoute roles={['citizen', 'admin']}>
              <ReportIssuePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/citizen/complaints"
          element={
            <ProtectedRoute roles={['citizen', 'admin']}>
              <MyComplaintsPage />
            </ProtectedRoute>
          }
        />

        {/* Officer & Field Worker */}
        <Route
          path="/officer"
          element={
            <ProtectedRoute roles={['officer', 'field_worker', 'admin']}>
              <OfficerDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/officer/complaints"
          element={
            <ProtectedRoute roles={['officer', 'field_worker', 'admin']}>
              <ComplaintsQueuePage />
            </ProtectedRoute>
          }
        />

        {/* Admin */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute roles={['admin']}>
              <AdminDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/complaints"
          element={
            <ProtectedRoute roles={['admin']}>
              <ComplaintsQueuePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/departments"
          element={
            <ProtectedRoute roles={['admin']}>
              <AdminDepartmentsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/users"
          element={
            <ProtectedRoute roles={['admin']}>
              <AdminUsersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/settings"
          element={
            <ProtectedRoute roles={['admin']}>
              <AdminSettingsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/audit-logs"
          element={
            <ProtectedRoute roles={['admin']}>
              <AdminAuditLogsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/database"
          element={
            <ProtectedRoute roles={['admin']}>
              <AdminDatabasePage />
            </ProtectedRoute>
          }
        />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
