import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './hooks/useAuth';
import DashboardLayout from './layouts/DashboardLayout';
import VendorLayout from './layouts/VendorLayout';
import LoadingSpinner from './components/ui/LoadingSpinner';

import LoginPage from './pages/LoginPage';
import VendorRegisterPage from './pages/VendorRegisterPage';
import VendorStatusPage from './pages/VendorStatusPage';

import OverviewPage from './pages/OverviewPage';
import VendorsPage from './pages/VendorsPage';
import VendorProfilePage from './pages/VendorProfilePage';
import QuotationsPage from './pages/QuotationsPage';
import RecommendationsPage from './pages/RecommendationsPage';
import RiskIntelligencePage from './pages/RiskIntelligencePage';
import PurchaseOrdersPage from './pages/PurchaseOrdersPage';
import AnalyticsPage from './pages/AnalyticsPage';
import AssistantPage from './pages/AssistantPage';
import SettingsPage from './pages/SettingsPage';
import AgentCommandCenterPage from './pages/AgentCommandCenterPage';
import ProcurementMissionsPage from './pages/ProcurementMissionsPage';
import ApprovalCenterPage from './pages/ApprovalCenterPage';
import AgentActivityHistoryPage from './pages/AgentActivityHistoryPage';
import ProactiveAlertsPage from './pages/ProactiveAlertsPage';
import AdminVendorManagementPage from './pages/AdminVendorManagementPage';

import VendorDashboardPage from './pages/vendor/VendorDashboardPage';
import VendorOrdersPage from './pages/vendor/VendorOrdersPage';
import VendorOrderDetailsPage from './pages/vendor/VendorOrderDetailsPage';
import VendorTrackingShipmentsPage from './pages/vendor/VendorTrackingShipmentsPage';
import VendorQuotationsPage from './pages/vendor/VendorQuotationsPage';
import VendorProductsPage from './pages/vendor/VendorProductsPage';
import VendorInvoicesPage from './pages/vendor/VendorInvoicesPage';
import VendorNotificationsPage from './pages/vendor/VendorNotificationsPage';
import VendorProfileDocumentsPage from './pages/vendor/VendorProfileDocumentsPage';
import VendorPerformancePage from './pages/vendor/VendorPerformancePage';
import VendorSupportSettingsPage from './pages/vendor/VendorSupportSettingsPage';

const getRoleHome = (user) => {
  if (!user) return '/login';
  if (user.role === 'admin') return '/admin/dashboard';
  if (user.role === 'vendor') {
    return user.accountStatus === 'ACTIVE' ? '/vendor/dashboard' : '/vendor/status';
  }
  return '/manager/dashboard';
};

const ProtectedInternalRoute = ({ children, requireAdmin = false }) => {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <LoadingSpinner label="Verifying VendorIQ session..." />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === 'vendor') {
    return <Navigate to={getRoleHome(user)} replace />;
  }
  if (requireAdmin && user.role !== 'admin') {
    return <Navigate to="/manager/dashboard" replace />;
  }
  return children;
};

const ProtectedVendorRoute = ({ children, allowPending = false }) => {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <LoadingSpinner label="Verifying Vendor Portal session..." />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'vendor') {
    return <Navigate to={getRoleHome(user)} replace />;
  }
  if (!allowPending && user.accountStatus !== 'ACTIVE') {
    return <Navigate to="/vendor/status" replace />;
  }
  return children;
};

const AppRoutes = () => {
  const { user } = useAuth();

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to={getRoleHome(user)} replace /> : <LoginPage />} />
      <Route path="/vendor/register" element={<VendorRegisterPage />} />
      <Route
        path="/vendor/status"
        element={
          <ProtectedVendorRoute allowPending>
            <VendorStatusPage />
          </ProtectedVendorRoute>
        }
      />

      {/* Vendor Portal (15 Sidebar Pages) */}
      <Route
        path="/vendor"
        element={
          <ProtectedVendorRoute>
            <VendorLayout />
          </ProtectedVendorRoute>
        }
      >
        <Route index element={<Navigate to="/vendor/dashboard" replace />} />
        <Route path="dashboard" element={<VendorDashboardPage />} />
        <Route path="orders" element={<VendorOrdersPage defaultFilter="All" />} />
        <Route path="orders/new" element={<VendorOrdersPage defaultFilter="New" />} />
        <Route path="orders/:id" element={<VendorOrderDetailsPage />} />
        <Route path="tracking" element={<VendorTrackingShipmentsPage mode="tracking" />} />
        <Route path="shipments" element={<VendorTrackingShipmentsPage mode="shipments" />} />
        <Route path="quotations" element={<VendorQuotationsPage />} />
        <Route path="products" element={<VendorProductsPage />} />
        <Route path="invoices" element={<VendorInvoicesPage />} />
        <Route path="notifications" element={<VendorNotificationsPage />} />
        <Route path="profile" element={<VendorProfileDocumentsPage mode="profile" />} />
        <Route path="documents" element={<VendorProfileDocumentsPage mode="documents" />} />
        <Route path="performance" element={<VendorPerformancePage />} />
        <Route path="support" element={<VendorSupportSettingsPage mode="support" />} />
        <Route path="settings" element={<VendorSupportSettingsPage mode="settings" />} />
      </Route>

      {/* Admin & Procurement Manager Portal */}
      <Route
        path="/"
        element={
          <ProtectedInternalRoute>
            <DashboardLayout />
          </ProtectedInternalRoute>
        }
      >
        <Route index element={<OverviewPage />} />
        <Route path="admin/dashboard" element={<OverviewPage />} />
        <Route path="manager/dashboard" element={<OverviewPage />} />
        <Route
          path="admin/vendors"
          element={
            <ProtectedInternalRoute requireAdmin>
              <AdminVendorManagementPage />
            </ProtectedInternalRoute>
          }
        />
        <Route path="vendors" element={<VendorsPage />} />
        <Route path="vendors/:id" element={<VendorProfilePage />} />
        <Route path="quotations" element={<QuotationsPage />} />
        <Route path="recommendations" element={<RecommendationsPage />} />
        <Route path="risk" element={<RiskIntelligencePage />} />
        <Route path="purchase-orders" element={<PurchaseOrdersPage />} />
        <Route path="analytics" element={<AnalyticsPage />} />
        <Route path="assistant" element={<AssistantPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="agents" element={<AgentCommandCenterPage />} />
        <Route path="missions" element={<ProcurementMissionsPage />} />
        <Route path="approvals" element={<ApprovalCenterPage />} />
        <Route path="agent-memory" element={<AgentActivityHistoryPage defaultTab="memory" />} />
        <Route path="agent-history" element={<AgentActivityHistoryPage defaultTab="logs" />} />
        <Route path="proactive-alerts" element={<ProactiveAlertsPage />} />
      </Route>

      <Route path="*" element={<Navigate to={getRoleHome(user)} replace />} />
    </Routes>
  );
};

const App = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
