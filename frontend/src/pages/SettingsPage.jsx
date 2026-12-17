import React, { useEffect, useState } from 'react';
import { Settings, Database, Bot, RotateCcw, UserCheck } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../hooks/useAuth';

const SettingsPage = () => {
  const { user, updateUser } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [company, setCompany] = useState(user?.company || 'NexaTech Manufacturing');
  const [department, setDepartment] = useState(user?.department || 'Strategic Procurement');
  const [saving, setSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');

  const [health, setHealth] = useState(null);
  const [resetting, setResetting] = useState(false);
  const [resetMsg, setResetMsg] = useState('');

  useEffect(() => {
    api.get('/system/health').then((res) => setHealth(res.data)).catch(() => {});
  }, []);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    setProfileMsg('');
    try {
      const res = await api.put('/auth/profile', { name, company, department });
      updateUser(res.data.user);
      setProfileMsg('Profile updated in MongoDB.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetDemo = async () => {
    setResetting(true);
    setResetMsg('');
    try {
      const res = await api.post('/system/reset-demo');
      setResetMsg(res.data.message);
    } catch (err) {
      setResetMsg(err.response?.data?.message || 'Reset failed.');
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-center gap-2">
          <UserCheck className="h-5 w-5 text-blue-600" />
          <h2 className="text-base font-bold text-slate-900">Account & Role Settings</h2>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Full Name</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Role</label>
              <input
                disabled
                value={user?.role === 'admin' ? 'Administrator' : 'Procurement Manager'}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-500"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Company</label>
              <input
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Department</label>
              <input
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
          </div>
          {profileMsg && <p className="font-semibold text-emerald-700">{profileMsg}</p>}
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-blue-600 px-5 py-2 font-semibold text-white hover:bg-blue-700"
          >
            {saving ? 'Saving...' : 'Save Profile'}
          </button>
        </form>
      </div>

      {/* System Status */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Database className="h-4.5 w-4.5 text-emerald-600" /> Database Engine
          </div>
          <p className="mt-2 text-xs text-slate-600">
            Mode: <strong className="text-slate-900">{health?.database?.mode || 'Checking...'}</strong>
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            Mongoose ReadyState: {health?.database?.readyState === 1 ? 'Connected (1)' : 'Connecting'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Bot className="h-4.5 w-4.5 text-violet-600" /> AI Intelligence Mode
          </div>
          <p className="mt-2 text-xs text-slate-600">
            Provider: <strong className="text-slate-900">{health?.llmProvider || 'deterministic-demo'}</strong>
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            All vendor scoring & risk models execute deterministically on backend MongoDB records.
          </p>
        </div>
      </div>

      {/* Demo Data Reset */}
      <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Settings className="h-4.5 w-4.5 text-amber-600" /> Demonstration Dataset Management
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Restore the complete NexaTech Manufacturing sample dataset (10 vendors, 16 quotations, 11 POs, 34 performance records, risk assessments & alerts).
            </p>
          </div>
          <button
            type="button"
            disabled={resetting}
            onClick={handleResetDemo}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <RotateCcw className={`h-4 w-4 ${resetting ? 'animate-spin' : ''}`} />
            {resetting ? 'Resetting...' : 'Reset Demo Data'}
          </button>
        </div>
        {resetMsg && <p className="mt-3 text-xs font-semibold text-emerald-700">{resetMsg}</p>}
      </div>
    </div>
  );
};

export default SettingsPage;
