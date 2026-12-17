import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Zap, ShieldCheck, ArrowRight, Sparkles, Lock, Mail, User } from 'lucide-react';
import { motion } from 'framer-motion';
import { useAuth } from '../hooks/useAuth';

const getLandingPathForUser = (userData) => {
  if (!userData) return '/login';
  if (userData.role === 'admin') return '/admin/dashboard';
  if (userData.role === 'vendor') {
    return userData.accountStatus === 'ACTIVE' ? '/vendor/dashboard' : '/vendor/status';
  }
  return '/manager/dashboard';
};

const LoginPage = () => {
  const { login, register } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('manager@nexatech.in');
  const [password, setPassword] = useState('Manager@123');
  const [role, setRole] = useState('procurement_manager');
  const [company, setCompany] = useState('NexaTech Manufacturing');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const loggedUser =
        mode === 'login'
          ? await login(email, password)
          : await register({ name, email, password, role, company });
      navigate(getLandingPathForUser(loggedUser));
    } catch (err) {
      setError(err.response?.data?.message || 'Authentication failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async (demoEmail, demoPassword) => {
    setError('');
    setLoading(true);
    try {
      const loggedUser = await login(demoEmail, demoPassword);
      navigate(getLandingPathForUser(loggedUser));
    } catch (err) {
      setError(err.response?.data?.message || 'Demo login failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-[#0B1120]">
      {/* Left Hero Panel */}
      <div className="hidden w-1/2 flex-col justify-between bg-gradient-to-br from-[#0B1120] via-[#111C35] to-[#1E1B4B] p-12 text-white lg:flex">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-violet-600 shadow-lg shadow-blue-600/30">
            <Zap className="h-6 w-6 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">
              Vendor<span className="text-blue-400">IQ</span>
            </h1>
            <p className="text-xs text-slate-400">Intelligent Vendor Relationship Agent</p>
          </div>
        </div>

        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="max-w-lg">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-xs font-semibold text-blue-300">
            <Sparkles className="h-3.5 w-3.5" /> Enterprise Procurement Intelligence
          </span>
          <h2 className="mt-5 text-4xl font-extrabold leading-tight tracking-tight">
            Smarter Suppliers. <br />
            <span className="bg-gradient-to-r from-blue-400 to-violet-400 bg-clip-text text-transparent">
              Safer Decisions.
            </span>{' '}
            Better Business.
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-slate-300">
            Compare PDF quotations in seconds, score vendors deterministically beyond lowest-price traps, detect supply chain risks early, and query your live procurement data with VendorIQ Intelligence.
          </p>

          <div className="mt-8 grid grid-cols-2 gap-4">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
              <p className="text-2xl font-bold text-blue-400">30/25/25/20</p>
              <p className="mt-1 text-xs text-slate-400">Explainable Multi-Factor Scoring Engine</p>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
              <p className="text-2xl font-bold text-violet-400">100% Grounded</p>
              <p className="mt-1 text-xs text-slate-400">AI Copilot & Risk Early-Warning System</p>
            </div>
          </div>
        </motion.div>

        <div className="flex items-center gap-2 text-xs text-slate-400">
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
          <span>Demo Environment: NexaTech Manufacturing Pvt. Ltd. (INR ₹)</span>
        </div>
      </div>

      {/* Right Auth Form */}
      <div className="flex w-full items-center justify-center bg-slate-50 p-6 lg:w-1/2">
        <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-xl">
          <div className="mb-6 flex items-center justify-between">
            <div>
              <h3 className="text-2xl font-bold text-slate-900">
                {mode === 'login' ? 'Sign in to VendorIQ' : 'Create Account'}
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                {mode === 'login'
                  ? 'Access procurement intelligence & vendor analytics'
                  : 'Register an Admin or Procurement Manager profile'}
              </p>
            </div>
          </div>

          {error && (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Full Name</label>
                  <div className="relative">
                    <User className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Ananya Sharma"
                      className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Role</label>
                    <select
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-600"
                    >
                      <option value="procurement_manager">Procurement Manager</option>
                      <option value="admin">Admin</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Company</label>
                    <input
                      type="text"
                      value={company}
                      onChange={(e) => setCompany(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-600"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Work Email</label>
              <div className="relative">
                <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="manager@nexatech.in"
                  className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-600/20 transition hover:opacity-95 disabled:opacity-50"
            >
              {loading ? 'Authenticating...' : mode === 'login' ? 'Sign In' : 'Create Account'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {/* One-Click Development Demo Access */}
          {import.meta.env.DEV && (
            <div className="mt-6 border-t border-slate-100 pt-5">
              <p className="mb-2.5 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Quick Demo Access (Dev Environment)
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleDemoLogin('manager@nexatech.in', 'Manager@123')}
                  className="rounded-xl border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
                >
                  Procurement Manager
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleDemoLogin('admin@nexatech.in', 'Admin@123')}
                  className="rounded-xl border border-violet-200 bg-violet-50/70 px-3 py-2 text-xs font-semibold text-violet-700 transition hover:bg-violet-100"
                >
                  Admin Login
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleDemoLogin('vendor@abcelectronics.in', 'Vendor@123')}
                  className="col-span-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100"
                >
                  Vendor Portal Demo (ABC Electronics)
                </button>
              </div>
            </div>
          )}

          <div className="mt-5 space-y-2 text-center text-xs text-slate-500">
            <p>
              {mode === 'login' ? "Don't have an internal account?" : 'Already have an account?'}{' '}
              <button
                type="button"
                onClick={() => {
                  setMode(mode === 'login' ? 'register' : 'login');
                  setError('');
                }}
                className="font-semibold text-blue-600 hover:underline"
              >
                {mode === 'login' ? 'Register here' : 'Sign in'}
              </button>
            </p>
            <p className="border-t border-slate-100 pt-2">
              Are you an electronics or hardware supplier?{' '}
              <button
                type="button"
                onClick={() => navigate('/vendor/register')}
                className="font-bold text-violet-600 hover:underline"
              >
                Register as a Vendor →
              </button>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
