import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Clock,
  Layers,
  MapPin,
  Shield,
  ShieldCheck,
  Target,
  Users,
  CheckCircle2,
  GitMerge,
} from 'lucide-react';
import { api } from '../services/api';
import { Complaint } from '../types';
import { ComplaintMap } from '../components/map/ComplaintMap';
import { useAuth, getHomePathForRole } from '../context/AuthContext';

export function LandingPage() {
  const { user } = useAuth();
  const [mapComplaints, setMapComplaints] = useState<Complaint[]>([]);
  const [deptCount, setDeptCount] = useState(6);

  useEffect(() => {
    api
      .get('/complaints/map')
      .then((res) => setMapComplaints(res.data.data || []))
      .catch(() => {});
    api
      .get('/departments')
      .then((res) => setDeptCount((res.data.data || []).length || 6))
      .catch(() => {});
  }, []);

  const openCount = mapComplaints.filter((c) => !['Resolved', 'Rejected'].includes(c.status)).length;
  const resolvedCount = mapComplaints.filter((c) => c.status === 'Resolved').length;
  const criticalCount = mapComplaints.filter(
    (c) => c.priority === 'Critical' && c.status !== 'Resolved'
  ).length;

  return (
    <div className="min-h-screen bg-[#F4F8F6] text-slate-900">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 bg-navy-900/95 backdrop-blur border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-teal-500/20 border border-teal-400/40 flex items-center justify-center">
              <Shield className="w-5 h-5 text-teal-400" />
            </div>
            <div>
              <div className="text-base font-extrabold text-white tracking-tight leading-none">
                Civic<span className="text-teal-400">Shield</span>
              </div>
              <div className="text-[10px] text-slate-400 tracking-widest uppercase">
                Infrastructure Intelligence
              </div>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
            <a href="#capabilities" className="hover:text-white transition">Capabilities</a>
            <a href="#live-map" className="hover:text-white transition">Live Map</a>
            <a href="#portals" className="hover:text-white transition">Role Portals</a>
          </nav>

          <div className="flex items-center gap-3">
            {user ? (
              <Link to={getHomePathForRole(user.role)} className="btn-primary !py-2 !px-4">
                Open Dashboard <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link to="/login" className="text-sm font-semibold text-slate-200 hover:text-white px-3 py-2">
                  Sign In
                </Link>
                <Link to="/register" className="btn-primary !py-2 !px-4">
                  Report an Issue
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-navy-900 text-white">
        <div
          className="absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 20%, #10B981 0%, transparent 45%), radial-gradient(circle at 80% 60%, #2563EB 0%, transparent 45%)',
          }}
        />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 py-16 lg:py-24 grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-500/15 border border-teal-400/30 text-teal-300 text-xs font-semibold mb-5">
              <ShieldCheck className="w-3.5 h-3.5" />
              Transparent GovTech Operations Platform
            </div>
            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight leading-[1.1]">
              Government Infrastructure Risk &amp;{' '}
              <span className="text-teal-400">Complaint Intelligence</span>
            </h1>
            <p className="mt-5 text-base sm:text-lg text-slate-300 max-w-2xl leading-relaxed">
              CivicShield transforms civic reporting into coordinated action — combining automated
              department routing, transparent 7-factor risk scoring, geospatial duplicate detection,
              evidence locking, and SLA escalation monitoring.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to={user ? getHomePathForRole(user.role) : '/register'} className="btn-primary !px-6 !py-3 !text-base">
                Report an Issue <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/25 bg-white/5 px-6 py-3 text-base font-semibold text-white hover:bg-white/10 transition"
              >
                Staff &amp; Officer Login
              </Link>
            </div>
            <p className="mt-4 text-xs text-slate-400">
              All prioritization uses a deterministic, admin-configurable rules engine — every risk
              score shows its exact mathematical breakdown.
            </p>
          </div>

          {/* Live Platform Counters */}
          <div className="lg:col-span-5 grid grid-cols-2 gap-4">
            {[
              { label: 'Active Civic Issues', value: openCount || '—', accent: 'text-teal-300' },
              { label: 'Critical Priority', value: criticalCount, accent: 'text-red-400' },
              { label: 'Issues Resolved', value: resolvedCount || '—', accent: 'text-emerald-300' },
              { label: 'Municipal Depts', value: deptCount, accent: 'text-sky-300' },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl bg-white/5 border border-white/10 p-5 backdrop-blur-sm"
              >
                <div className={`text-3xl font-extrabold tabular-nums ${item.accent}`}>
                  {item.value}
                </div>
                <div className="text-xs font-medium text-slate-300 mt-1">{item.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Capabilities */}
      <section id="capabilities" className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <h2 className="text-2xl sm:text-3xl font-bold text-navy-900">
            Built for accountable, data-driven public service
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Every workflow enforces role-based access control, immutable status trails, and
            real-time Socket.IO alerts.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[
            {
              icon: Target,
              title: '7-Factor Risk Scoring',
              desc: 'Transparently scores category severity, safety impact, affected population, issue age, location sensitivity, and nearby repeat density.',
            },
            {
              icon: GitMerge,
              title: 'Geospatial Duplicate Detection',
              desc: 'Uses MongoDB 2dsphere proximity queries and Jaccard text similarity to cluster duplicate reports while preserving every citizen record.',
            },
            {
              icon: Layers,
              title: 'Configurable Department Routing',
              desc: 'Automatically assigns roads, streetlights, water, drainage, sanitation, and traffic signal complaints with manual override history.',
            },
            {
              icon: Clock,
              title: 'Automated SLA & Escalations',
              desc: 'Background node-cron scheduler tracks configurable targets (24h/48h/5d/7d) and triggers multi-level escalation alerts on breaches.',
            },
            {
              icon: MapPin,
              title: 'Geographic Hotspot Analysis',
              desc: 'Interactive OpenStreetMap dashboard with clustering, category/priority filters, and statistical z-score hotspot detection.',
            },
            {
              icon: CheckCircle2,
              title: 'Tamper-Evident Evidence Log',
              desc: 'SHA-256 checksums lock submission, before-work, after-work, and resolution photographs with officer verification decisions.',
            },
          ].map((feat) => (
            <div key={feat.title} className="card p-6 hover:border-teal-300 transition">
              <div className="w-10 h-10 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center mb-4">
                <feat.icon className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-navy-900">{feat.title}</h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">{feat.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Live Map Preview */}
      <section id="live-map" className="max-w-7xl mx-auto px-4 sm:px-6 pb-16">
        <div className="card p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-xl font-bold text-navy-900">Live Municipal Infrastructure Map</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Showing {mapComplaints.length} geocoded civic reports across city wards (powered by Leaflet &amp; OpenStreetMap).
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs font-semibold">
              <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-red-600" /> Critical</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-orange-500" /> High</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Medium</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-teal-600" /> Low</span>
            </div>
          </div>
          <ComplaintMap complaints={mapComplaints} height="420px" />
        </div>
      </section>

      {/* Role Portals */}
      <section id="portals" className="bg-navy-900 text-white py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-10">
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold">Dedicated Role-Based Portals</h2>
              <p className="text-sm text-slate-300 mt-1">
                Sign in with the pre-seeded demo credentials on the login screen (password: <code className="text-saffron-500">JanSeva@2027</code>).
              </p>
            </div>
            <Link to="/login" className="btn-primary">
              Launch Portal <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              { role: 'Citizen (Aarav)', email: 'aarav.sharma@citizen.in', desc: 'Report issues with map pin & photos, track status, rate resolution or reopen.' },
              { role: 'Dept. Officer (Rajesh)', email: 'rajesh.kulkarni@civicshield.gov.in', desc: 'Verify reports, link duplicates, dispatch workers, monitor department SLA.' },
              { role: 'Field Worker (Vikram)', email: 'vikram.gowda@civicshield.gov.in', desc: 'View assigned locations, update work progress, upload before & after evidence.' },
              { role: 'Gov. Admin (Dr. Kavitha)', email: 'kavitha.rao@civicshield.gov.in', desc: 'Configure departments, routing rules, SLAs, risk weights, and audit logs.' },
            ].map((p) => (
              <div key={p.role} className="rounded-xl bg-white/5 border border-white/10 p-5">
                <div className="flex items-center gap-2 text-teal-300 font-bold text-sm">
                  <Users className="w-4 h-4" /> {p.role}
                </div>
                <p className="text-xs text-slate-300 mt-2 leading-relaxed">{p.desc}</p>
                <div className="mt-4 pt-3 border-t border-white/10 text-[11px] font-mono text-slate-200 truncate">
                  {p.email}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="bg-navy-950 text-slate-400 py-6 border-t border-white/5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span>&copy; 2026 CivicShield — Government Infrastructure Risk &amp; Complaint Intelligence Platform</span>
          <span>Built with React, TypeScript, Express, MongoDB 2dsphere, Socket.IO &amp; Leaflet</span>
        </div>
      </footer>
    </div>
  );
}
