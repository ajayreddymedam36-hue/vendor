import React, { useState, useEffect, useCallback } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Building2,
  FileText,
  Sparkles,
  ShieldAlert,
  ClipboardList,
  BarChart3,
  Bot,
  Settings,
  Bell,
  LogOut,
  Menu,
  X,
  Check,
  CheckCheck,
  Zap,
  Cpu,
  Rocket,
  ShieldCheck,
  History,
  Radar,
  Brain,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import api from '../services/api';
import { formatDate } from '../utils/formatters';

const navItems = [
  { to: '/', label: 'Overview', icon: LayoutDashboard },
  { to: '/vendors', label: 'Vendors', icon: Building2 },
  { to: '/quotations', label: 'Quotations', icon: FileText },
  { to: '/recommendations', label: 'AI Recommendations', icon: Sparkles },
  { to: '/risk', label: 'Risk Intelligence', icon: ShieldAlert },
  { to: '/purchase-orders', label: 'Purchase Orders', icon: ClipboardList },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/assistant', label: 'AI Assistant', icon: Bot },
  { to: '/settings', label: 'Settings', icon: Settings },
];

const adminNavItems = [
  { to: '/admin/vendors', label: 'Vendor Approvals & Mgmt', icon: ShieldCheck },
];

const agenticNavItems = [
  { to: '/agent-memory', label: 'Hindsight Memory', icon: Brain },
  { to: '/agents', label: 'Agent Command Center', icon: Cpu },
  { to: '/missions', label: 'Procurement Missions', icon: Rocket },
  { to: '/approvals', label: 'Approval Center', icon: ShieldCheck },
  { to: '/agent-history', label: 'Agent Activity History', icon: History },
  { to: '/proactive-alerts', label: 'Proactive Alerts', icon: Radar },
];

const allNavItems = [...navItems, ...adminNavItems, ...agenticNavItems];

const DashboardLayout = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [alerts, setAlerts] = useState([]);
  const [counts, setCounts] = useState({ unreadCount: 0, unresolvedCount: 0 });
  const [pendingApprovals, setPendingApprovals] = useState(0);

  const fetchAlerts = useCallback(async () => {
    try {
      const [alertRes, aprRes] = await Promise.all([
        api.get('/alerts'),
        api.get('/approvals', { params: { status: 'Pending' } }),
      ]);
      setAlerts(alertRes.data.data || []);
      setCounts(alertRes.data.counts || { unreadCount: 0, unresolvedCount: 0 });
      setPendingApprovals(aprRes.data.pendingCount || 0);
    } catch {
      // silent
    }
  }, []);

  useEffect(() => {
    fetchAlerts();
  }, [fetchAlerts, location.pathname]);

  const handleMarkRead = async (id) => {
    await api.patch(`/alerts/${id}/read`);
    fetchAlerts();
  };

  const handleResolveAlert = async (id) => {
    await api.patch(`/alerts/${id}/resolve`);
    fetchAlerts();
  };

  const handleMarkAllRead = async () => {
    await api.patch('/alerts/mark-all-read');
    fetchAlerts();
  };

  const currentNav =
    allNavItems.find((n) => (n.to === '/' ? location.pathname === '/' : location.pathname.startsWith(n.to))) ||
    allNavItems[0];

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const SidebarContent = () => (
    <div className="flex h-full flex-col bg-[#0B1120] text-slate-200">
      {/* Brand Header */}
      <div className="border-b border-slate-800/80 px-5 py-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-violet-600 shadow-lg shadow-blue-600/25">
              <Zap className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold tracking-tight text-white">
                Vendor<span className="text-blue-400">IQ</span>
              </h1>
              <p className="text-[10px] font-medium leading-tight text-slate-400">
                Smarter Suppliers. Safer Decisions.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                  isActive
                    ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white shadow-md shadow-blue-900/40'
                    : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                }`
              }
            >
              <Icon className="h-4.5 w-4.5 shrink-0" />
              <span>{item.label}</span>
              {item.to === '/risk' && counts.unresolvedCount > 0 && (
                <span className="ml-auto rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-300">
                  {counts.unresolvedCount}
                </span>
              )}
            </NavLink>
          );
        })}

        {user?.role === 'admin' && (
          <>
            <div className="pt-4 pb-1 px-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-violet-400/80">
                Admin Governance
              </p>
            </div>
            {adminNavItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setSidebarOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                      isActive
                        ? 'bg-gradient-to-r from-violet-600 to-blue-600 text-white shadow-md'
                        : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                    }`
                  }
                >
                  <Icon className="h-4.5 w-4.5 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </NavLink>
              );
            })}
          </>
        )}

        <div className="pt-4 pb-1 px-3">
          <p className="text-[10px] font-bold uppercase tracking-wider text-blue-400/80">
            Multi-Agent Platform
          </p>
        </div>
        {agenticNavItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                  isActive
                    ? 'bg-gradient-to-r from-violet-600 to-blue-600 text-white shadow-md shadow-violet-900/40'
                    : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                }`
              }
            >
              <Icon className="h-4.5 w-4.5 shrink-0" />
              <span className="truncate">{item.label}</span>
              {item.to === '/approvals' && pendingApprovals > 0 && (
                <span className="ml-auto rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                  {pendingApprovals}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Bottom User Card */}
      <div className="border-t border-slate-800/80 p-4">
        <div className="rounded-xl bg-slate-900/90 p-3 ring-1 ring-slate-800">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-white">{user?.name || 'User'}</p>
              <p className="truncate text-[11px] text-slate-400">
                {user?.role === 'admin' ? 'Administrator' : 'Procurement Manager'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign Out"
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-rose-400"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-2 truncate border-t border-slate-800 pt-2 text-[10px] text-slate-500">
            {user?.company || 'NexaTech Manufacturing'}
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden w-64 shrink-0 lg:block">
        <div className="fixed inset-y-0 left-0 w-64">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
          />
          <div className="relative z-10 w-64">
            <SidebarContent />
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Navbar */}
        <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
          <div className="flex h-16 items-center justify-between px-4 sm:px-6">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <h2 className="text-base font-bold text-slate-900 sm:text-lg">{currentNav.label}</h2>
                <p className="hidden text-xs text-slate-500 sm:block">
                  Smarter Suppliers. Safer Decisions. Better Business.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => navigate('/missions')}
                className="hidden items-center gap-1.5 rounded-xl bg-[#0B1120] px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-slate-800 md:inline-flex"
              >
                <Rocket className="h-3.5 w-3.5 text-blue-400" />
                Start Mission
              </button>
              <button
                type="button"
                onClick={() => navigate('/assistant')}
                className="hidden items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:opacity-95 sm:inline-flex"
              >
                <Bot className="h-3.5 w-3.5" />
                Ask VendorIQ AI
              </button>

              {/* Smart Alerts Dropdown */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setAlertsOpen((o) => !o)}
                  className="relative rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-50"
                >
                  <Bell className="h-4.5 w-4.5" />
                  {counts.unreadCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                      {counts.unreadCount}
                    </span>
                  )}
                </button>

                {alertsOpen && (
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl border border-slate-200 bg-white shadow-xl z-40">
                    <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                      <div>
                        <p className="text-sm font-bold text-slate-900">Smart Alerts</p>
                        <p className="text-[11px] text-slate-500">
                          {counts.unreadCount} unread · {counts.unresolvedCount} unresolved
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
                      >
                        <CheckCheck className="h-3.5 w-3.5" /> Mark all read
                      </button>
                    </div>
                    <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
                      {alerts.length === 0 ? (
                        <p className="p-6 text-center text-xs text-slate-500">No alerts at this time.</p>
                      ) : (
                        alerts.slice(0, 8).map((a) => (
                          <div
                            key={a._id}
                            className={`p-3.5 text-xs transition ${a.isRead ? 'bg-white' : 'bg-blue-50/40'}`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                                {a.category}
                              </span>
                              <span className="text-[10px] text-slate-400">{formatDate(a.alertDate)}</span>
                            </div>
                            <p className="mt-1.5 font-semibold text-slate-900">{a.title}</p>
                            <p className="mt-0.5 text-slate-600">{a.description}</p>
                            <p className="mt-1 text-[11px] font-medium text-blue-700">
                              Action: {a.recommendedAction}
                            </p>
                            <div className="mt-2 flex items-center gap-2">
                              {!a.isRead && (
                                <button
                                  type="button"
                                  onClick={() => handleMarkRead(a._id)}
                                  className="text-[11px] font-semibold text-slate-600 hover:text-slate-900"
                                >
                                  Mark read
                                </button>
                              )}
                              {!a.isResolved ? (
                                <button
                                  type="button"
                                  onClick={() => handleResolveAlert(a._id)}
                                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 hover:text-emerald-700"
                                >
                                  <Check className="h-3 w-3" /> Resolve
                                </button>
                              ) : (
                                <span className="text-[11px] font-medium text-emerald-600">Resolved</span>
                              )}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                    <div className="border-t border-slate-100 px-4 py-2.5 text-center">
                      <button
                        type="button"
                        onClick={() => {
                          setAlertsOpen(false);
                          navigate('/risk');
                        }}
                        className="text-xs font-semibold text-blue-600 hover:underline"
                      >
                        View all alerts & risk intelligence →
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Page Container */}
        <main className="flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default DashboardLayout;
