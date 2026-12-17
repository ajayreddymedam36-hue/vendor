import React, { useEffect, useState, useCallback } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import api from '../../services/api';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import { formatDate } from '../../utils/formatters';

const VendorNotificationsPage = () => {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/vendor/notifications');
      setNotifications(res.data.data || []);
      setUnreadCount(res.data.unreadCount || 0);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const markRead = async (id) => {
    await api.patch(`/vendor/notifications/${id}/read`);
    load();
  };

  const markAll = async () => {
    await api.patch('/vendor/notifications/read-all');
    load();
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <Bell className="h-5 w-5 text-blue-600" />
          <div>
            <h2 className="text-lg font-bold text-slate-900">Vendor Notifications</h2>
            <p className="text-xs text-slate-500">{unreadCount} unread notification(s)</p>
          </div>
        </div>
        <button
          type="button"
          onClick={markAll}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <CheckCheck className="h-4 w-4 text-blue-600" /> Mark All as Read
        </button>
      </div>

      <div className="space-y-3">
        {notifications.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
            No notifications in your inbox yet.
          </div>
        ) : (
          notifications.map((n) => (
            <div
              key={n._id}
              className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-4 shadow-sm text-xs ${
                n.isRead ? 'border-slate-200 bg-white' : 'border-blue-200 bg-blue-50/40'
              }`}
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                    {n.category}
                  </span>
                  <span className="font-bold text-slate-900">{n.title}</span>
                  <span className="text-[11px] text-slate-400">· {formatDate(n.alertDate)}</span>
                </div>
                <p className="mt-1 text-slate-600">{n.description}</p>
                {n.recommendedAction && (
                  <p className="mt-0.5 text-[11px] font-semibold text-blue-700">Next: {n.recommendedAction}</p>
                )}
              </div>
              {!n.isRead && (
                <button
                  type="button"
                  onClick={() => markRead(n._id)}
                  className="rounded-xl border border-blue-200 bg-white px-3 py-1.5 font-semibold text-blue-700 hover:bg-blue-50"
                >
                  Mark as Read
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default VendorNotificationsPage;
