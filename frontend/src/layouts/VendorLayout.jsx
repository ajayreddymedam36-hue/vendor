import React, { useState, useEffect, useCallback } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  ClipboardList,
  Inbox,
  MapPin,
  FileText,
  Package,
  Truck,
  Receipt,
  Bell,
  Building2,
  FileCheck2,
  TrendingUp,
  LifeBuoy,
  Settings,
  LogOut,
  Menu,
  X,
  Zap,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import api from '../services/api';

const vendorNavItems = [
  { to: '/vendor/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/vendor/orders', label: 'My Orders', icon: ClipboardList, end: true },
  { to: '/vendor/orders/new', label: 'New Orders', icon: Inbox },
  { to: '/vendor/tracking', label: 'Order Tracking', icon: MapPin },
  { to: '/vendor/quotations', label: 'Quotations', icon: FileText },
  { to: '/vendor/products', label: 'Products & Inventory', icon: Package },
  { to: '/vendor/shipments', label: 'Shipments', icon: Truck },
  { to: '/vendor/invoices', label: 'Invoices & Payments', icon: Receipt },
  { to: '/vendor/notifications', label: 'Notifications', icon: Bell },
  { to: '/vendor/profile', label: 'Business Profile', icon: Building2 },
  { to: '/vendor/documents', label: 'Documents & Verification', icon: FileCheck2 },
  { to: '/vendor/performance', label: 'Performance Analytics', icon: TrendingUp },
  { to: '/vendor/support', label: 'Support', icon: LifeBuoy },
  { to: '/vendor/settings', label: 'Settings', icon: Settings },
];

const VendorLayout = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const loadUnread = useCallback(async () => {
    try {
      const res = await api.get('/vendor/notifications');
      setUnreadCount(res.data.unreadCount || 0);
    } catch {
      // silent
    }
  }, []);

  useEffect(() => {
    loadUnread();
  }, [loadUnread, location.pathname]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const currentNav =
    vendorNavItems.find((item) =>
      item.end ? location.pathname === item.to : location.pathname.startsWith(item.to)
    ) || vendorNavItems[0];

  const SidebarContent = () => (
    <div className="flex h-full flex-col bg-[#0B1120] text-slate-200">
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
              <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
                Vendor Portal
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

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {vendorNavItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3.5 py-2 text-xs font-medium transition-all ${
                  isActive
                    ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white shadow-md'
                    : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
              {item.to === '/vendor/notifications' && unreadCount > 0 && (
                <span className="ml-auto rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-300">
                  {unreadCount}
                </span>
              )}
            </NavLink>
          );
        })}

        {/* 15. Logout Sidebar Item */}
        <button
          type="button"
          onClick={handleLogout}
          className="mt-2 flex w-full items-center gap-3 rounded-xl px-3.5 py-2 text-xs font-medium text-rose-300 transition hover:bg-rose-500/10 hover:text-rose-200"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          <span>Logout</span>
        </button>
      </nav>

      <div className="border-t border-slate-800/80 p-4">
        <div className="rounded-xl bg-slate-900/90 p-3 ring-1 ring-slate-800">
          <p className="truncate text-xs font-semibold text-white">{user?.company || 'Vendor Partner'}</p>
          <p className="truncate text-[11px] text-slate-400">{user?.name}</p>
          <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
            <ShieldCheck className="h-3 w-3" /> Verified Supplier
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      <aside className="no-print hidden w-64 shrink-0 lg:block">
        <div className="fixed inset-y-0 left-0 w-64">
          <SidebarContent />
        </div>
      </aside>

      {sidebarOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div onClick={() => setSidebarOpen(false)} className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs" />
          <div className="relative z-10 w-64">
            <SidebarContent />
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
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
                  {user?.company || 'Vendor'} · VendorIQ Supplier Self-Service Portal
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => navigate('/vendor/notifications')}
                className="relative rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
              >
                <Bell className="h-4.5 w-4.5" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default VendorLayout;
