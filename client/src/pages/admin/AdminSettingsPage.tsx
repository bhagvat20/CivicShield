import React, { useEffect, useState } from 'react';
import { CheckCircle2, Info, Save, Settings } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api';
import { SLAConfig, SystemSettings } from '../../types';
import { LoadingSpinner, PriorityBadge } from '../../components/ui/Badges';

export function AdminSettingsPage() {
  const [settings, setSettings] = useState<SystemSettings | null>(null);
  const [slaConfigs, setSlaConfigs] = useState<SLAConfig[]>([]);
  const [aiStatus, setAiStatus] = useState<{ configured: boolean; provider: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    Promise.all([api.get('/admin/settings'), api.get('/sla/configs')])
      .then(([sRes, cRes]) => {
        setSettings(sRes.data.data);
        setAiStatus(sRes.data.aiStatus);
        setSlaConfigs(cRes.data.data || []);
      })
      .finally(() => setLoading(false));
  }, []);

  const saveSettings = async () => {
    if (!settings) return;
    setMsg('');
    setErr('');
    try {
      await api.put('/admin/settings', {
        duplicateDetection: settings.duplicateDetection,
        riskWeights: settings.riskWeights,
        priorityThresholds: settings.priorityThresholds,
        hotspot: settings.hotspot,
      });
      setMsg('Intelligence engine settings saved to MongoDB.');
    } catch (error) {
      setErr(getApiErrorMessage(error));
    }
  };

  const saveSLA = async (cfg: SLAConfig) => {
    setMsg('');
    setErr('');
    try {
      await api.put(`/sla/configs/${cfg.priority}`, {
        targetHours: cfg.targetHours,
        warningThresholdPercent: cfg.warningThresholdPercent,
        escalationRules: cfg.escalationRules,
      });
      setMsg(`SLA policy for ${cfg.priority} updated.`);
    } catch (error) {
      setErr(getApiErrorMessage(error));
    }
  };

  if (loading || !settings) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy-900 flex items-center gap-2">
          <Settings className="w-6 h-6 text-teal-600" /> System &amp; Intelligence Engine Settings
        </h1>
        <p className="text-sm text-slate-500">
          Tune SLA targets, risk-scoring weights, duplicate detection thresholds, and hotspot sensitivity live.
        </p>
      </div>

      {msg && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-sm text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" /> {msg}
        </div>
      )}
      {err && <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-2.5 text-sm text-red-700">{err}</div>}

      {/* Honest AI Integration Status */}
      <div className="rounded-xl bg-navy-900 text-white p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <Info className="w-5 h-5 text-teal-400 shrink-0 mt-0.5" />
          <div>
            <div className="text-sm font-bold">
              AI Service Layer Status: {aiStatus?.configured ? `Connected (${aiStatus.provider})` : 'Not Configured (Deterministic Rules Mode)'}
            </div>
            <p className="text-xs text-slate-300 mt-0.5">
              CivicShield uses transparent weighted formulas and MongoDB geospatial algorithms — zero unverified AI claims.
            </p>
          </div>
        </div>
        <span className="text-[11px] font-mono px-2.5 py-1 rounded bg-white/10 text-teal-300">
          mode: {aiStatus?.configured ? 'external-ai' : 'deterministic'}
        </span>
      </div>

      {/* SLA Targets */}
      <div className="card p-5 space-y-4">
        <h2 className="text-base font-bold text-navy-900">Configurable SLA Targets</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {slaConfigs.map((cfg, idx) => (
            <div key={cfg.priority} className="rounded-xl border border-slate-200 p-4 space-y-3">
              <PriorityBadge priority={cfg.priority} />
              <div>
                <label className="label-text">Target Hours</label>
                <input
                  type="number"
                  min={1}
                  max={720}
                  className="input-field tabular-nums"
                  value={cfg.targetHours}
                  onChange={(e) => {
                    const copy = [...slaConfigs];
                    copy[idx] = { ...cfg, targetHours: Number(e.target.value) };
                    setSlaConfigs(copy);
                  }}
                />
              </div>
              <div>
                <label className="label-text">Warning at (%)</label>
                <input
                  type="number"
                  min={25}
                  max={95}
                  className="input-field tabular-nums"
                  value={cfg.warningThresholdPercent}
                  onChange={(e) => {
                    const copy = [...slaConfigs];
                    copy[idx] = { ...cfg, warningThresholdPercent: Number(e.target.value) };
                    setSlaConfigs(copy);
                  }}
                />
              </div>
              <button onClick={() => saveSLA(cfg)} className="btn-secondary w-full !py-1.5 !text-xs">
                Save {cfg.priority} SLA
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Duplicate Detection + Risk Weights */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="card p-5 space-y-4">
          <h2 className="text-base font-bold text-navy-900">Duplicate Detection Parameters</h2>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="label-text">Proximity Radius (meters)</label>
              <input
                type="number"
                className="input-field tabular-nums"
                value={settings.duplicateDetection.distanceMeters}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    duplicateDetection: {
                      ...settings.duplicateDetection,
                      distanceMeters: Number(e.target.value),
                    },
                  })
                }
              />
            </div>
            <div>
              <label className="label-text">Time Window (days)</label>
              <input
                type="number"
                className="input-field tabular-nums"
                value={settings.duplicateDetection.timeWindowDays}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    duplicateDetection: {
                      ...settings.duplicateDetection,
                      timeWindowDays: Number(e.target.value),
                    },
                  })
                }
              />
            </div>
            <div>
              <label className="label-text">Text Similarity Threshold (0–1)</label>
              <input
                type="number"
                step="0.01"
                className="input-field tabular-nums"
                value={settings.duplicateDetection.textSimilarityThreshold}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    duplicateDetection: {
                      ...settings.duplicateDetection,
                      textSimilarityThreshold: Number(e.target.value),
                    },
                  })
                }
              />
            </div>
            <div>
              <label className="label-text">Combined Match Threshold</label>
              <input
                type="number"
                step="0.01"
                className="input-field tabular-nums"
                value={settings.duplicateDetection.combinedScoreThreshold}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    duplicateDetection: {
                      ...settings.duplicateDetection,
                      combinedScoreThreshold: Number(e.target.value),
                    },
                  })
                }
              />
            </div>
          </div>
          <h3 className="text-sm font-bold text-navy-900 pt-2 border-t border-slate-100">Priority Thresholds (0–100)</h3>
          <div className="grid grid-cols-3 gap-3">
            {(['critical', 'high', 'medium'] as const).map((k) => (
              <div key={k}>
                <label className="label-text">{k}</label>
                <input
                  type="number"
                  className="input-field tabular-nums"
                  value={settings.priorityThresholds[k]}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      priorityThresholds: {
                        ...settings.priorityThresholds,
                        [k]: Number(e.target.value),
                      },
                    })
                  }
                />
              </div>
            ))}
          </div>
        </div>

        <div className="card p-5 space-y-3">
          <h2 className="text-base font-bold text-navy-900">7-Factor Risk Scoring Weights</h2>
          <p className="text-xs text-slate-500">Weights are automatically normalized to sum to 100%.</p>
          <div className="space-y-2.5">
            {(
              Object.entries(settings.riskWeights) as Array<[keyof SystemSettings['riskWeights'], number]>
            ).map(([k, val]) => (
              <div key={k} className="flex items-center gap-3">
                <span className="w-40 text-xs font-semibold text-slate-700 capitalize">
                  {k.replace(/([A-Z])/g, ' $1')}
                </span>
                <input
                  type="range"
                  min={0}
                  max={0.5}
                  step={0.01}
                  value={val}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      riskWeights: { ...settings.riskWeights, [k]: Number(e.target.value) },
                    })
                  }
                  className="flex-1 accent-teal-600"
                />
                <span className="w-12 text-right text-xs font-mono font-bold text-navy-900">
                  {val.toFixed(2)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="flex justify-end">
        <button onClick={saveSettings} className="btn-primary !px-6">
          <Save className="w-4 h-4" /> Save Engine Configuration
        </button>
      </div>
    </div>
  );
}
