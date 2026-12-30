import React, { useEffect, useState } from 'react';
import { Flame, Layers, MapPin } from 'lucide-react';
import { api } from '../services/api';
import { CategoryRef, Complaint, HotspotCell, WARDS } from '../types';
import { ComplaintMap } from '../components/map/ComplaintMap';
import { useAuth } from '../context/AuthContext';
import { LoadingSpinner } from '../components/ui/Badges';

export function GeoIntelligencePage() {
  const { user } = useAuth();
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [categories, setCategories] = useState<CategoryRef[]>([]);
  const [hotspots, setHotspots] = useState<HotspotCell[]>([]);
  const [loading, setLoading] = useState(true);

  const [markerMode, setMarkerMode] = useState<'priority' | 'category'>('priority');
  const [showHotspots, setShowHotspots] = useState(true);
  const [priority, setPriority] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [ward, setWard] = useState('');
  const [resolvedFilter, setResolvedFilter] = useState('');

  const isStaff = user?.role === 'officer' || user?.role === 'admin';

  const load = async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (priority) params.set('priority', priority);
    if (categoryId) params.set('categoryId', categoryId);
    if (ward) params.set('ward', ward);
    if (resolvedFilter) params.set('resolved', resolvedFilter);
    if (user?.role === 'field_worker') params.set('scope', 'assigned');

    try {
      const [mapRes, hsRes] = await Promise.all([
        api.get(`/complaints/map?${params.toString()}`),
        isStaff ? api.get('/analytics/hotspots') : Promise.resolve({ data: { data: { hotspots: [] } } }),
      ]);
      setComplaints(mapRes.data.data || []);
      setHotspots(hsRes.data.data?.hotspots || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    api.get('/categories').then((r) => setCategories(r.data.data || []));
  }, []);

  useEffect(() => {
    load();
  }, [priority, categoryId, ward, resolvedFilter]);

  const wardCounts = complaints.reduce<Record<string, { total: number; critical: number; riskSum: number }>>(
    (acc, c) => {
      if (!acc[c.ward]) acc[c.ward] = { total: 0, critical: 0, riskSum: 0 };
      acc[c.ward].total++;
      if (c.priority === 'Critical') acc[c.ward].critical++;
      acc[c.ward].riskSum += c.riskScore || 0;
      return acc;
    },
    {}
  );
  const wardList = Object.entries(wardCounts)
    .map(([name, s]) => ({ name, ...s, avgRisk: Math.round(s.riskSum / s.total) }))
    .sort((a, b) => b.total - a.total);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-900 flex items-center gap-2">
            <MapPin className="w-6 h-6 text-teal-600" /> Geographic Intelligence Dashboard
          </h1>
          <p className="text-sm text-slate-500">
            Interactive OpenStreetMap with marker clustering, ward distribution, and z-score hotspot overlays.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setMarkerMode(markerMode === 'priority' ? 'category' : 'priority')}
            className="btn-secondary !py-1.5 !text-xs"
          >
            <Layers className="w-3.5 h-3.5" /> Color by: {markerMode === 'priority' ? 'Priority' : 'Category'}
          </button>
          {isStaff && (
            <button
              onClick={() => setShowHotspots((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                showHotspots
                  ? 'bg-red-50 border-red-300 text-red-700'
                  : 'bg-white border-slate-300 text-slate-600'
              }`}
            >
              <Flame className="w-3.5 h-3.5" /> Hotspots {showHotspots ? 'ON' : 'OFF'}
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="card p-3.5 grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <select className="input-field !py-1.5" value={priority} onChange={(e) => setPriority(e.target.value)}>
          <option value="">All Priorities</option>
          <option value="Critical">Critical</option>
          <option value="High">High</option>
          <option value="Medium">Medium</option>
          <option value="Low">Low</option>
        </select>
        <select className="input-field !py-1.5" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c._id} value={c._id}>{c.name}</option>
          ))}
        </select>
        <select className="input-field !py-1.5" value={ward} onChange={(e) => setWard(e.target.value)}>
          <option value="">All Wards</option>
          {WARDS.map((w) => (
            <option key={w} value={w}>{w}</option>
          ))}
        </select>
        <select className="input-field !py-1.5" value={resolvedFilter} onChange={(e) => setResolvedFilter(e.target.value)}>
          <option value="">All Statuses</option>
          <option value="false">Unresolved Only</option>
          <option value="true">Resolved Only</option>
        </select>
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 card p-3">
          {loading ? (
            <LoadingSpinner label="Rendering geospatial layers..." />
          ) : (
            <ComplaintMap
              complaints={complaints}
              hotspots={hotspots}
              showHotspots={showHotspots && isStaff}
              markerMode={markerMode}
              height="560px"
            />
          )}
        </div>

        <div className="lg:col-span-4 space-y-4">
          {isStaff && hotspots.length > 0 && (
            <div className="card p-4 space-y-3">
              <h2 className="text-sm font-bold text-navy-900 flex items-center gap-1.5">
                <Flame className="w-4 h-4 text-red-600" /> Detected Hotspots (z-score)
              </h2>
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {hotspots.map((h) => (
                  <div
                    key={h.id}
                    className={`p-2.5 rounded-lg border text-xs ${
                      h.isHotspot
                        ? 'bg-red-50 border-red-200'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-navy-900">{h.topWard}</span>
                      <span className="font-mono font-bold text-[11px] text-red-700">z={h.zScore}</span>
                    </div>
                    <div className="text-slate-600 mt-0.5">
                      {h.count} reports ({h.openCount} open) &bull; Avg Risk {h.avgRisk}/100
                    </div>
                    <div className="text-[11px] text-slate-500">Top: {h.topCategory}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="card p-4 space-y-3">
            <h2 className="text-sm font-bold text-navy-900">Ward-Wise Distribution</h2>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {wardList.map((w) => (
                <button
                  key={w.name}
                  onClick={() => setWard(ward === w.name ? '' : w.name)}
                  className={`w-full text-left p-2.5 rounded-lg border text-xs transition ${
                    ward === w.name
                      ? 'border-teal-500 bg-teal-50'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between font-semibold text-navy-900">
                    <span className="truncate">{w.name}</span>
                    <span className="tabular-nums">{w.total}</span>
                  </div>
                  <div className="mt-1 w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                    <div
                      className="h-full bg-teal-600 rounded-full"
                      style={{ width: `${Math.min(100, (w.total / Math.max(1, wardList[0]?.total || 1)) * 100)}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    Avg Risk {w.avgRisk}/100 {w.critical > 0 ? `• ${w.critical} critical` : ''}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
