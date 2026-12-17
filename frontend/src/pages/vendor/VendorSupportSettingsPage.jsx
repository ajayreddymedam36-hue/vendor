import React, { useEffect, useState, useCallback } from 'react';
import { LifeBuoy, Settings, Plus, Send, Lock } from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../hooks/useAuth';
import Modal from '../../components/ui/Modal';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import { formatDate } from '../../utils/formatters';

const VendorSupportSettingsPage = ({ mode = 'support' }) => {
  const { user, updateUser } = useAuth();
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(mode === 'support');
  const [modalOpen, setModalOpen] = useState(false);
  const [ticketForm, setTicketForm] = useState({
    subject: '',
    category: 'Order Issue',
    priority: 'Medium',
    message: '',
  });
  const [replyTexts, setReplyTexts] = useState({});

  // Settings state
  const [name, setName] = useState(user?.name || '');
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });
  const [settingsMsg, setSettingsMsg] = useState('');

  const loadTickets = useCallback(async () => {
    if (mode !== 'support') return;
    setLoading(true);
    try {
      const res = await api.get('/vendor/support');
      setTickets(res.data.data || []);
    } finally {
      setLoading(false);
    }
  }, [mode]);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  const handleCreateTicket = async (e) => {
    e.preventDefault();
    await api.post('/vendor/support', ticketForm);
    setModalOpen(false);
    setTicketForm({ subject: '', category: 'Order Issue', priority: 'Medium', message: '' });
    loadTickets();
  };

  const handleReply = async (id) => {
    const text = (replyTexts[id] || '').trim();
    if (!text) return;
    await api.post(`/vendor/support/${id}/reply`, { message: text });
    setReplyTexts({ ...replyTexts, [id]: '' });
    loadTickets();
  };

  const handleUpdateAccount = async (e) => {
    e.preventDefault();
    setSettingsMsg('');
    const res = await api.put('/auth/profile', { name });
    updateUser(res.data.user);
    setSettingsMsg('Account name updated.');
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setSettingsMsg('');
    try {
      const res = await api.put('/auth/password', pwForm);
      setSettingsMsg(res.data.message);
      setPwForm({ currentPassword: '', newPassword: '' });
    } catch (err) {
      setSettingsMsg(err.response?.data?.message || 'Password update failed.');
    }
  };

  if (loading) return <LoadingSpinner />;

  if (mode === 'settings') {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <Settings className="h-5 w-5 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900">Vendor Portal Account Settings</h2>
          </div>
          {settingsMsg && (
            <div className="mb-4 rounded-xl bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-800">
              {settingsMsg}
            </div>
          )}
          <form onSubmit={handleUpdateAccount} className="space-y-3 text-xs">
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Account Holder Name</label>
              <input value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Email</label>
              <input disabled value={user?.email || ''} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-500" />
            </div>
            <button type="submit" className="rounded-xl bg-blue-600 px-4 py-2 font-semibold text-white">
              Save Account Info
            </button>
          </form>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <Lock className="h-4.5 w-4.5 text-slate-700" />
            <h3 className="text-sm font-bold text-slate-900">Change Password</h3>
          </div>
          <form onSubmit={handleChangePassword} className="space-y-3 text-xs">
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Current Password</label>
              <input
                type="password"
                required
                value={pwForm.currentPassword}
                onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">New Password (min 6 chars)</label>
              <input
                type="password"
                required
                minLength={6}
                value={pwForm.newPassword}
                onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <button type="submit" className="rounded-xl bg-slate-900 px-4 py-2 font-semibold text-white">
              Update Password
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <LifeBuoy className="h-5 w-5 text-blue-600" />
          <div>
            <h2 className="text-lg font-bold text-slate-900">Supplier Support Desk</h2>
            <p className="text-xs text-slate-500">Raise inquiries on purchase orders, invoices, or verification documents.</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2 text-xs font-semibold text-white"
        >
          <Plus className="h-4 w-4" /> New Support Ticket
        </button>
      </div>

      <div className="space-y-4">
        {tickets.map((t) => (
          <div key={t._id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <span className="font-mono font-bold text-blue-700">{t.ticketNumber}</span> ·{' '}
                <span className="font-bold text-slate-900">{t.subject}</span>
                <p className="text-[11px] text-slate-500">
                  {t.category} · Priority {t.priority} · Updated {formatDate(t.updatedAt)}
                </p>
              </div>
              <span className="rounded-full bg-blue-50 px-3 py-1 font-bold text-blue-700">{t.status}</span>
            </div>

            <div className="mt-3 space-y-2">
              {t.messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`rounded-xl p-3 ${m.senderRole === 'vendor' ? 'bg-slate-50' : 'bg-blue-50/50'}`}
                >
                  <p className="font-bold text-slate-900">
                    {m.senderName} <span className="font-normal text-slate-400">({m.senderRole})</span>
                  </p>
                  <p className="mt-0.5 text-slate-700">{m.message}</p>
                </div>
              ))}
            </div>

            <div className="mt-3 flex gap-2">
              <input
                value={replyTexts[t._id] || ''}
                onChange={(e) => setReplyTexts({ ...replyTexts, [t._id]: e.target.value })}
                placeholder="Write a follow-up reply..."
                className="flex-1 rounded-xl border border-slate-200 px-3 py-2"
              />
              <button
                type="button"
                onClick={() => handleReply(t._id)}
                className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-4 py-2 font-semibold text-white"
              >
                <Send className="h-3.5 w-3.5" /> Reply
              </button>
            </div>
          </div>
        ))}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Support Ticket">
        <form onSubmit={handleCreateTicket} className="space-y-4 text-xs">
          <div>
            <label className="mb-1 block font-semibold">Subject *</label>
            <input
              required
              value={ticketForm.subject}
              onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-semibold">Category</label>
              <select
                value={ticketForm.category}
                onChange={(e) => setTicketForm({ ...ticketForm, category: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              >
                <option>Order Issue</option>
                <option>Payment & Invoice</option>
                <option>Document Verification</option>
                <option>Technical Portal</option>
                <option>General</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold">Priority</label>
              <select
                value={ticketForm.priority}
                onChange={(e) => setTicketForm({ ...ticketForm, priority: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              >
                <option>Low</option>
                <option>Medium</option>
                <option>High</option>
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block font-semibold">Message *</label>
            <textarea
              rows={3}
              required
              value={ticketForm.message}
              onChange={(e) => setTicketForm({ ...ticketForm, message: e.target.value })}
              className="w-full rounded-xl border border-slate-200 p-3"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2">
              Cancel
            </button>
            <button type="submit" className="rounded-xl bg-blue-600 px-4 py-2 font-semibold text-white">
              Submit Ticket
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default VendorSupportSettingsPage;
