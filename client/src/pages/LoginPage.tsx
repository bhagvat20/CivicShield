import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, Shield } from 'lucide-react';
import { useAuth, getHomePathForRole } from '../context/AuthContext';
import { getApiErrorMessage } from '../services/api';

const DEMO_ACCOUNTS = [
  { label: 'Citizen (Aarav)', email: 'aarav.sharma@citizen.in', badge: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  { label: 'Officer (Rajesh)', email: 'rajesh.kulkarni@civicshield.gov.in', badge: 'bg-orange-50 text-orange-800 border-orange-200' },
  { label: 'Worker (Vikram)', email: 'vikram.gowda@civicshield.gov.in', badge: 'bg-amber-50 text-amber-800 border-amber-200' },
  { label: 'Admin (Dr. Kavitha)', email: 'kavitha.rao@civicshield.gov.in', badge: 'bg-navy-900 text-emerald-300 border-navy-800' },
];

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(email, password);
      navigate(getHomePathForRole(user.role), { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Invalid email or password'));
    } finally {
      setSubmitting(false);
    }
  };

  const quickFill = (demoEmail: string) => {
    setEmail(demoEmail);
    setPassword('JanSeva@2027');
    setError('');
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-[#F4F8F6]">
      <div className="hidden lg:flex lg:col-span-5 bg-navy-900 text-white p-12 flex-col justify-between relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-25"
          style={{
            backgroundImage: 'radial-gradient(circle at 20% 80%, #059669 0%, transparent 50%), radial-gradient(circle at 85% 15%, #EA580C 0%, transparent 45%)',
          }}
        />
        <div className="relative">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-lg bg-teal-500/20 border border-teal-400/40 flex items-center justify-center">
              <Shield className="w-6 h-6 text-teal-400" />
            </div>
            <div>
              <div className="text-lg font-extrabold tracking-tight">
                Civic<span className="text-teal-400">Shield</span>
              </div>
              <div className="text-[10px] uppercase tracking-widest text-slate-400">
                GovTech Command Platform
              </div>
            </div>
          </Link>
        </div>

        <div className="relative space-y-4">
          <h1 className="text-3xl font-bold leading-tight">
            Unified Infrastructure Risk &amp; Complaint Intelligence
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Secure RBAC-protected workspace for citizens, department officers, field workers, and
            municipal administrators.
          </p>
        </div>

        <div className="relative text-xs text-slate-400">
          JWT Authentication &bull; Department-Level Isolation &bull; Immutable Audit Trails
        </div>
      </div>

      <div className="lg:col-span-7 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          <div className="lg:hidden mb-6 flex items-center gap-2">
            <Shield className="w-6 h-6 text-teal-600" />
            <span className="text-lg font-extrabold text-navy-900">CivicShield</span>
          </div>

          <h2 className="text-2xl font-bold text-navy-900">Sign in to CivicShield</h2>
          <p className="mt-1 text-sm text-slate-600">
            Access your civic portal or operations console.
          </p>

          {error && (
            <div className="mt-4 flex items-center gap-2 rounded-lg bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4 card p-6">
            <div>
              <label className="label-text">Email Address</label>
              <input
                type="email"
                required
                className="input-field"
                placeholder="name@civicshield.gov.in"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div>
              <label className="label-text">Password</label>
              <input
                type="password"
                required
                className="input-field"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <button type="submit" disabled={submitting} className="btn-navy w-full !py-2.5">
              {submitting ? 'Authenticating...' : 'Sign In'} <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="mt-5 card p-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2.5">
              Quick Demo Access (password: JanSeva@2027)
            </div>
            <div className="grid grid-cols-2 gap-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => quickFill(acc.email)}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold border transition hover:opacity-90 ${acc.badge}`}
                >
                  Fill {acc.label}
                </button>
              ))}
            </div>
          </div>

          <p className="mt-5 text-center text-sm text-slate-600">
            New citizen?{' '}
            <Link to="/register" className="font-semibold text-teal-600 hover:text-teal-700">
              Create a citizen account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
