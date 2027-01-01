import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  GitMerge,
  Lock,
  RefreshCw,
  ShieldAlert,
  Star,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { format, formatDistanceToNow } from 'date-fns';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, getApiErrorMessage } from '../services/api';
import {
  Complaint,
  COMPLAINT_STATUSES,
  DepartmentRef,
  DuplicateCandidate,
  EscalationItem,
  EvidenceItem,
  FeedbackItem,
  StatusHistoryItem,
  User,
} from '../types';
import { useAuth } from '../context/AuthContext';
import {
  LoadingSpinner,
  PriorityBadge,
  RiskScorePill,
  SLAChip,
  StatusBadge,
} from '../components/ui/Badges';
import { ComplaintMap } from '../components/map/ComplaintMap';

interface DetailPayload {
  complaint: Complaint;
  statusHistory: StatusHistoryItem[];
  assignments: Array<{
    _id: string;
    assignmentType: string;
    notes: string;
    departmentId?: DepartmentRef;
    officerId?: User;
    fieldWorkerId?: User;
    assignedBy?: User;
    assignedAt: string;
  }>;
  evidence: EvidenceItem[];
  escalations: EscalationItem[];
  feedback: FeedbackItem[];
  linkedDuplicates: Array<{
    _id: string;
    trackingNumber: string;
    title: string;
    status: string;
    ward: string;
    reporterId?: { name: string };
  }>;
}

export function ComplaintDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [data, setData] = useState<DetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Action states
  const [statusForm, setStatusForm] = useState({ status: 'In Progress', explanation: '', completionSummary: '' });
  const [workers, setWorkers] = useState<User[]>([]);
  const [departments, setDepartments] = useState<DepartmentRef[]>([]);
  const [assignForm, setAssignForm] = useState({ departmentId: '', fieldWorkerId: '', notes: '' });
  const [duplicates, setDuplicates] = useState<DuplicateCandidate[]>([]);
  const [dupLoading, setDupLoading] = useState(false);
  const [verifyNotes, setVerifyNotes] = useState('');
  const [escalateReason, setEscalateReason] = useState('');
  const [evidenceStage, setEvidenceStage] = useState('before_work');
  const [evidenceCaption, setEvidenceCaption] = useState('');
  const [evidenceFiles, setEvidenceFiles] = useState<File[]>([]);
  const [feedbackForm, setFeedbackForm] = useState({
    rating: 5,
    timelinessRating: 5,
    qualityRating: 5,
    comment: '',
    reopen: false,
    reopenReason: '',
  });
  const [busy, setBusy] = useState(false);

  const isStaff = user?.role === 'officer' || user?.role === 'admin';
  const isWorker = user?.role === 'field_worker';
  const isCitizen = user?.role === 'citizen';

  const loadDetail = async () => {
    if (!id) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/complaints/${id}`);
      const payload = res.data.data as DetailPayload;
      setData(payload);
      setStatusForm((prev) => ({
        ...prev,
        status: isWorker ? 'In Progress' : payload.complaint.status,
      }));
      setAssignForm((prev) => ({
        ...prev,
        departmentId: payload.complaint.departmentId?._id || '',
        fieldWorkerId: payload.complaint.assignedWorkerId?._id || '',
      }));
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to load complaint dossier'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDetail();
    if (isStaff) {
      api.get('/users/workers').then((r) => setWorkers(r.data.data || [])).catch(() => {});
      api.get('/departments').then((r) => setDepartments(r.data.data || [])).catch(() => {});
    }
  }, [id]);

  const runAction = async (fn: () => Promise<void>, successMsg: string) => {
    setBusy(true);
    setNotice('');
    setError('');
    try {
      await fn();
      setNotice(successMsg);
      await loadDetail();
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleLoadDuplicates = async () => {
    if (!id) return;
    setDupLoading(true);
    try {
      const res = await api.get(`/complaints/${id}/duplicates`);
      setDuplicates(res.data.data || []);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setDupLoading(false);
    }
  };

  const handleEvidenceUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !evidenceFiles.length) return;
    await runAction(async () => {
      const fd = new FormData();
      fd.append('stage', isCitizen ? 'submission' : evidenceStage);
      fd.append('caption', evidenceCaption);
      evidenceFiles.forEach((f) => fd.append('photos', f));
      await api.post(`/complaints/${id}/evidence`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setEvidenceFiles([]);
      setEvidenceCaption('');
    }, 'Evidence photographs uploaded and locked with SHA-256 checksum.');
  };

  if (loading) return <LoadingSpinner label="Loading complaint dossier..." />;
  if (error && !data) {
    return (
      <div className="card p-8 text-center">
        <AlertTriangle className="w-8 h-8 text-red-500 mx-auto mb-2" />
        <h2 className="text-lg font-bold text-slate-900">Access Error</h2>
        <p className="text-sm text-slate-600 mt-1">{error}</p>
        <Link to="/" className="btn-secondary mt-4">Return Home</Link>
      </div>
    );
  }
  if (!data) return null;

  const { complaint, statusHistory, assignments, evidence, escalations, feedback, linkedDuplicates } = data;
  const stageIndex = ['Submitted', 'Under Verification', 'Verified', 'Assigned', 'In Progress', 'Resolved'].indexOf(
    complaint.status
  );

  const riskChartData = (complaint.riskBreakdown || []).map((f) => ({
    name: f.factor.replace(' Base Risk', '').replace('Unresolved ', '').replace(' / Nearby Reports', ''),
    contribution: f.weightedContribution,
    normalized: f.normalizedScore,
  }));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <button
            onClick={() => window.history.back()}
            className="text-xs font-semibold text-slate-500 hover:text-navy-900 inline-flex items-center gap-1 mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back
          </button>
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded bg-navy-900 text-teal-300">
              {complaint.trackingNumber}
            </span>
            <PriorityBadge priority={complaint.priority} />
            <RiskScorePill score={complaint.riskScore} />
            <StatusBadge status={complaint.status} />
            {complaint.slaBreached && complaint.status !== 'Resolved' && (
              <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700 border border-red-300">
                SLA Breached
              </span>
            )}
            {complaint.escalatedLevel > 0 && (
              <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 border border-purple-300">
                Escalated L{complaint.escalatedLevel}
              </span>
            )}
          </div>
          <h1 className="text-2xl font-bold text-navy-900">{complaint.title}</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {complaint.categoryId?.name} &bull; {complaint.departmentId?.name} &bull; {complaint.ward}
          </p>
        </div>

        <div className="card px-4 py-3 text-right shrink-0">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            SLA Target ({complaint.slaTargetHours}h)
          </div>
          <div className="mt-1">
            <SLAChip dueDate={complaint.slaDueDate} status={complaint.status} breached={complaint.slaBreached} />
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">
            Due {format(new Date(complaint.slaDueDate), 'dd MMM, HH:mm')}
          </div>
        </div>
      </div>

      {notice && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-sm text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" /> {notice}
        </div>
      )}
      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-2.5 text-sm text-red-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
        </div>
      )}

      {/* Master / Duplicate notice */}
      {complaint.duplicateOf && (
        <div className="rounded-xl bg-purple-50 border border-purple-200 p-4 text-sm text-purple-900 flex items-center justify-between gap-3">
          <div>
            <strong>Linked Duplicate Record:</strong> This citizen report is preserved and linked to
            master case <span className="font-mono font-bold">{complaint.duplicateOf.trackingNumber}</span>{' '}
            — {complaint.duplicateOf.title}.
          </div>
          <Link to={`/complaints/${complaint.duplicateOf._id}`} className="btn-secondary !py-1.5 !text-xs shrink-0">
            Open Master Case
          </Link>
        </div>
      )}

      {/* 8-Stage Progress Stepper */}
      <div className="card p-4 overflow-x-auto">
        <div className="flex items-center min-w-[600px]">
          {['Submitted', 'Under Verification', 'Verified', 'Assigned', 'In Progress', 'Resolved'].map(
            (step, idx) => {
              const done = stageIndex >= idx;
              return (
                <React.Fragment key={step}>
                  <div className="flex flex-col items-center flex-1">
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold border-2 ${
                        done
                          ? 'bg-teal-600 border-teal-600 text-white'
                          : 'bg-white border-slate-300 text-slate-400'
                      }`}
                    >
                      {done ? '✓' : idx + 1}
                    </div>
                    <span className={`mt-1.5 text-[11px] font-semibold ${done ? 'text-navy-900' : 'text-slate-400'}`}>
                      {step}
                    </span>
                  </div>
                  {idx < 5 && (
                    <div className={`h-0.5 flex-1 -mt-5 ${stageIndex > idx ? 'bg-teal-600' : 'bg-slate-200'}`} />
                  )}
                </React.Fragment>
              );
            }
          )}
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Left column */}
        <div className="lg:col-span-7 space-y-6">
          {/* Description & Metadata */}
          <div className="card p-5 space-y-4">
            <h2 className="text-base font-bold text-navy-900">Issue Summary</h2>
            <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
              {complaint.description}
            </p>
            <div className="grid sm:grid-cols-2 gap-3 pt-3 border-t border-slate-100 text-xs">
              <div>
                <span className="text-slate-400 block">Address</span>
                <span className="font-medium text-slate-800">{complaint.address}</span>
              </div>
              <div>
                <span className="text-slate-400 block">Reported By</span>
                <span className="font-medium text-slate-800">
                  {complaint.reporterId?.name || 'Citizen'}{' '}
                  {complaint.reporterId?.phone ? `• ${complaint.reporterId.phone}` : ''}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">Assigned Officer</span>
                <span className="font-medium text-slate-800">
                  {complaint.assignedOfficerId?.name || 'Pending'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">Assigned Field Worker</span>
                <span className="font-medium text-slate-800">
                  {complaint.assignedWorkerId?.name || 'Not dispatched yet'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">Affected People (est.)</span>
                <span className="font-semibold tabular-nums text-slate-800">
                  ~{complaint.affectedPeopleCount.toLocaleString()}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">Verification</span>
                <span className="font-semibold text-slate-800">{complaint.verificationStatus}</span>
              </div>
            </div>
            {complaint.completionSummary && (
              <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900">
                <strong>Resolution Report:</strong> {complaint.completionSummary}
              </div>
            )}
          </div>

          {/* Transparent 7-Factor Risk Score Breakdown */}
          <div className="card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-navy-900">
                  Transparent Risk Score Breakdown ({complaint.riskScore}/100)
                </h2>
                <p className="text-xs text-slate-500">
                  {complaint.riskModelLabel} — NOT an opaque AI claim.
                </p>
              </div>
              {isStaff && (
                <button
                  disabled={busy}
                  onClick={() =>
                    runAction(
                      () => api.post(`/complaints/${complaint._id}/recalculate-risk`).then(() => {}),
                      'Risk score recalculated with live database weights.'
                    )
                  }
                  className="btn-secondary !py-1.5 !text-xs"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Recalculate
                </button>
              )}
            </div>

            {riskChartData.length > 0 && (
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={riskChartData} layout="vertical" margin={{ left: 10, right: 16 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis type="number" tick={{ fontSize: 11 }} />
                    <YAxis dataKey="name" type="category" width={135} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="contribution" name="Weighted Pts" fill="#059669" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}

            <div className="divide-y divide-slate-100 text-xs">
              {(complaint.riskBreakdown || []).map((f) => (
                <div key={f.factor} className="py-2 flex items-start justify-between gap-3">
                  <div>
                    <div className="font-semibold text-slate-800">
                      {f.factor}{' '}
                      <span className="font-normal text-slate-500">({f.rawValue})</span>
                    </div>
                    <div className="text-slate-500">{f.explanation}</div>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <span className="font-bold text-navy-900">+{f.weightedContribution} pts</span>
                    <div className="text-[10px] text-slate-400">wt {Math.round(f.weight * 100)}%</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Evidence Gallery & Upload */}
          <div className="card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-navy-900 flex items-center gap-2">
                <Camera className="w-4 h-4 text-teal-600" /> Evidence Locker ({evidence.length})
              </h2>
              <span className="text-[11px] font-medium text-slate-500 inline-flex items-center gap-1">
                <Lock className="w-3 h-3" /> SHA-256 tamper-locked
              </span>
            </div>

            {evidence.length > 0 ? (
              <div className="grid sm:grid-cols-2 gap-3">
                {evidence.map((ev) => (
                  <div key={ev._id} className="rounded-lg border border-slate-200 overflow-hidden bg-slate-50">
                    <a href={ev.url} target="_blank" rel="noreferrer">
                      <img src={ev.url} alt={ev.caption || ev.originalName} className="w-full h-40 object-cover" />
                    </a>
                    <div className="p-2.5 space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold uppercase text-[10px] px-1.5 py-0.5 rounded bg-navy-900 text-white">
                          {ev.stage.replace('_', ' ')}
                        </span>
                        <span
                          className={`text-[10px] font-bold uppercase ${
                            ev.verificationStatus === 'approved'
                              ? 'text-emerald-700'
                              : ev.verificationStatus === 'rejected'
                              ? 'text-red-600'
                              : 'text-amber-700'
                          }`}
                        >
                          {ev.verificationStatus}
                        </span>
                      </div>
                      <div className="text-slate-700 font-medium truncate">{ev.caption || ev.originalName}</div>
                      <div className="text-[10px] text-slate-400 font-mono truncate" title={ev.checksumSha256}>
                        SHA256: {ev.checksumSha256.slice(0, 18)}...
                      </div>
                      {isStaff && ev.verificationStatus === 'pending' && (
                        <div className="flex gap-2 pt-1.5">
                          <button
                            disabled={busy}
                            onClick={() =>
                              runAction(
                                () =>
                                  api
                                    .patch(`/complaints/${complaint._id}/evidence/${ev._id}/verify`, {
                                      verificationStatus: 'approved',
                                      verificationNotes: 'Verified clear photo evidence',
                                    })
                                    .then(() => {}),
                                'Evidence approved.'
                              )
                            }
                            className="flex-1 text-[11px] font-semibold bg-emerald-600 text-white py-1 rounded hover:bg-emerald-700"
                          >
                            Approve
                          </button>
                          <button
                            disabled={busy}
                            onClick={() =>
                              runAction(
                                () =>
                                  api
                                    .patch(`/complaints/${complaint._id}/evidence/${ev._id}/verify`, {
                                      verificationStatus: 'rejected',
                                      verificationNotes: 'Blurry or irrelevant image',
                                    })
                                    .then(() => {}),
                                'Evidence rejected.'
                              )
                            }
                            className="flex-1 text-[11px] font-semibold bg-red-600 text-white py-1 rounded hover:bg-red-700"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">No photographic evidence uploaded yet.</p>
            )}

            <form onSubmit={handleEvidenceUpload} className="pt-3 border-t border-slate-100 space-y-2.5">
              <div className="grid sm:grid-cols-2 gap-2.5">
                {!isCitizen && (
                  <select
                    className="input-field !py-1.5"
                    value={evidenceStage}
                    onChange={(e) => setEvidenceStage(e.target.value)}
                  >
                    <option value="verification">Verification Photo</option>
                    <option value="before_work">Before Work</option>
                    <option value="after_work">After Work</option>
                    <option value="resolution">Resolution Evidence</option>
                  </select>
                )}
                <input
                  className="input-field !py-1.5"
                  placeholder="Caption (optional)"
                  value={evidenceCaption}
                  onChange={(e) => setEvidenceCaption(e.target.value)}
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={(e) => setEvidenceFiles(Array.from(e.target.files || []).slice(0, 5))}
                  className="text-xs flex-1"
                />
                <button
                  type="submit"
                  disabled={busy || evidenceFiles.length === 0}
                  className="btn-secondary !py-1.5 !text-xs"
                >
                  Upload Evidence
                </button>
              </div>
            </form>
          </div>

          {/* Duplicate Detection (Staff only) */}
          {isStaff && !complaint.duplicateOf && (
            <div className="card p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-navy-900 flex items-center gap-2">
                    <GitMerge className="w-4 h-4 text-teal-600" /> Duplicate Detection Engine
                  </h2>
                  <p className="text-xs text-slate-500">
                    Searches MongoDB 2dsphere radius + Jaccard/bigram text similarity.
                  </p>
                </div>
                <button onClick={handleLoadDuplicates} disabled={dupLoading} className="btn-secondary !py-1.5 !text-xs">
                  {dupLoading ? 'Scanning...' : 'Scan Duplicates'}
                </button>
              </div>

              {linkedDuplicates.length > 0 && (
                <div className="rounded-lg bg-purple-50 border border-purple-200 p-3 text-xs space-y-1">
                  <div className="font-bold text-purple-900">
                    {linkedDuplicates.length} Linked Duplicate Citizen Report(s) Preserved:
                  </div>
                  {linkedDuplicates.map((d) => (
                    <Link key={d._id} to={`/complaints/${d._id}`} className="block text-purple-700 hover:underline">
                      {d.trackingNumber} — {d.title} ({d.reporterId?.name || 'Citizen'})
                    </Link>
                  ))}
                </div>
              )}

              {duplicates.length > 0 && (
                <div className="space-y-2">
                  {duplicates.map((cand) => (
                    <div key={cand.complaint._id} className="rounded-lg border border-slate-200 p-3 flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-slate-600">
                            {cand.complaint.trackingNumber}
                          </span>
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800">
                            {Math.round(cand.combinedScore * 100)}% match
                          </span>
                        </div>
                        <div className="text-sm font-semibold text-navy-900 mt-0.5">{cand.complaint.title}</div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {cand.matchReasons.join(' • ')}
                        </div>
                      </div>
                      <button
                        disabled={busy}
                        onClick={() =>
                          runAction(
                            () =>
                              api
                                .post(`/complaints/${complaint._id}/duplicates/link`, {
                                  masterComplaintId: cand.complaint._id,
                                  notes: 'Confirmed duplicate by spatial & text review',
                                })
                                .then(() => {}),
                            `Linked to master complaint ${cand.complaint.trackingNumber}. Original record preserved.`
                          )
                        }
                        className="btn-navy !py-1.5 !px-3 !text-xs shrink-0"
                      >
                        Link to Master
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Citizen Feedback & Reopen */}
          {isCitizen && (complaint.status === 'Resolved' || feedback.length > 0) && (
            <div className="card p-5 space-y-4">
              <h2 className="text-base font-bold text-navy-900 flex items-center gap-2">
                <Star className="w-4 h-4 text-amber-500" /> Resolution Feedback
              </h2>
              {complaint.status === 'Resolved' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    runAction(
                      () => api.post(`/complaints/${complaint._id}/feedback`, feedbackForm).then(() => {}),
                      feedbackForm.reopen
                        ? 'Issue reopened and department notified.'
                        : 'Thank you for your feedback!'
                    );
                  }}
                  className="space-y-3"
                >
                  <div className="grid sm:grid-cols-3 gap-3">
                    {[
                      { key: 'rating', label: 'Overall Rating' },
                      { key: 'timelinessRating', label: 'Timeliness' },
                      { key: 'qualityRating', label: 'Work Quality' },
                    ].map((f) => (
                      <div key={f.key}>
                        <label className="label-text">{f.label}</label>
                        <select
                          className="input-field"
                          value={feedbackForm[f.key as 'rating' | 'timelinessRating' | 'qualityRating']}
                          onChange={(e) =>
                            setFeedbackForm({ ...feedbackForm, [f.key]: Number(e.target.value) })
                          }
                        >
                          {[5, 4, 3, 2, 1].map((n) => (
                            <option key={n} value={n}>{n} / 5 Stars</option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                  <textarea
                    rows={2}
                    className="input-field"
                    placeholder="Share feedback on the repair quality and department responsiveness..."
                    value={feedbackForm.comment}
                    onChange={(e) => setFeedbackForm({ ...feedbackForm, comment: e.target.value })}
                  />
                  <label className="flex items-center gap-2 text-xs font-semibold text-rose-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={feedbackForm.reopen}
                      onChange={(e) => setFeedbackForm({ ...feedbackForm, reopen: e.target.checked })}
                    />
                    Issue is not properly resolved — reopen this complaint
                  </label>
                  {feedbackForm.reopen && (
                    <textarea
                      required
                      minLength={5}
                      rows={2}
                      className="input-field"
                      placeholder="Explain why this issue needs to be reopened..."
                      value={feedbackForm.reopenReason}
                      onChange={(e) =>
                        setFeedbackForm({ ...feedbackForm, reopenReason: e.target.value })
                      }
                    />
                  )}
                  <button type="submit" disabled={busy} className={feedbackForm.reopen ? 'btn-navy' : 'btn-primary'}>
                    {feedbackForm.reopen ? 'Submit & Reopen Issue' : 'Submit Feedback'}
                  </button>
                </form>
              )}
              {feedback.length > 0 && (
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  {feedback.map((fb) => (
                    <div key={fb._id} className="text-xs bg-slate-50 rounded-lg p-3">
                      <div className="font-bold text-slate-800">
                        {fb.rating}/5 ★ {fb.reopened && <span className="text-rose-600 ml-1">(Reopened)</span>}
                      </div>
                      {fb.comment && <p className="text-slate-600 mt-0.5">{fb.comment}</p>}
                      {fb.reopenReason && <p className="text-rose-600 mt-0.5">Reason: {fb.reopenReason}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right column: Map, Operations Controls, Timeline */}
        <div className="lg:col-span-5 space-y-6">
          <div className="card p-4 space-y-2">
            <h2 className="text-sm font-bold text-navy-900">Issue Location</h2>
            <ComplaintMap complaints={[complaint]} height="240px" zoom={15} />
            <div className="text-[11px] font-mono text-slate-500">
              Lat {complaint.location.coordinates[1].toFixed(5)}, Lng{' '}
              {complaint.location.coordinates[0].toFixed(5)}
            </div>
          </div>

          {/* Status Update Panel (Staff & Field Worker) */}
          {(isStaff || isWorker) && (
            <div className="card p-5 space-y-3">
              <h2 className="text-sm font-bold uppercase tracking-wide text-navy-900">
                Update Resolution Status
              </h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runAction(
                    () =>
                      api.patch(`/complaints/${complaint._id}/status`, statusForm).then(() => {}),
                    `Status updated to "${statusForm.status}".`
                  );
                  setStatusForm((p) => ({ ...p, explanation: '' }));
                }}
                className="space-y-3"
              >
                <select
                  className="input-field"
                  value={statusForm.status}
                  onChange={(e) => setStatusForm({ ...statusForm, status: e.target.value })}
                >
                  {(isWorker ? ['In Progress', 'Resolved'] : COMPLAINT_STATUSES).map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
                <textarea
                  required
                  minLength={5}
                  rows={2}
                  className="input-field"
                  placeholder="Required explanation for this status change..."
                  value={statusForm.explanation}
                  onChange={(e) => setStatusForm({ ...statusForm, explanation: e.target.value })}
                />
                {statusForm.status === 'Resolved' && (
                  <textarea
                    rows={2}
                    className="input-field"
                    placeholder="Completion report summary..."
                    value={statusForm.completionSummary}
                    onChange={(e) => setStatusForm({ ...statusForm, completionSummary: e.target.value })}
                  />
                )}
                <button type="submit" disabled={busy} className="btn-primary w-full">
                  Update Status
                </button>
              </form>
            </div>
          )}

          {/* Verify & Assign Panel (Officer & Admin) */}
          {isStaff && (
            <>
              <div className="card p-5 space-y-3">
                <h2 className="text-sm font-bold uppercase tracking-wide text-navy-900 flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-teal-600" /> Verification Decision
                </h2>
                <input
                  className="input-field"
                  placeholder="Verification remarks..."
                  value={verifyNotes}
                  onChange={(e) => setVerifyNotes(e.target.value)}
                />
                <div className="grid grid-cols-2 gap-2">
                  <button
                    disabled={busy || verifyNotes.trim().length < 3}
                    onClick={() =>
                      runAction(
                        () =>
                          api
                            .post(`/complaints/${complaint._id}/verify`, {
                              verificationStatus: 'Verified',
                              notes: verifyNotes,
                            })
                            .then(() => {}),
                        'Complaint verified and risk score refreshed.'
                      )
                    }
                    className="btn-primary !py-2 !text-xs"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Verify Issue
                  </button>
                  <button
                    disabled={busy || verifyNotes.trim().length < 3}
                    onClick={() =>
                      runAction(
                        () =>
                          api
                            .post(`/complaints/${complaint._id}/verify`, {
                              verificationStatus: 'Flagged',
                              notes: verifyNotes,
                            })
                            .then(() => {}),
                        'Issue flagged for review.'
                      )
                    }
                    className="btn-secondary !py-2 !text-xs !text-red-700"
                  >
                    <XCircle className="w-3.5 h-3.5" /> Flag
                  </button>
                </div>
              </div>

              <div className="card p-5 space-y-3">
                <h2 className="text-sm font-bold uppercase tracking-wide text-navy-900">
                  Assign Field Worker / Reassign Dept
                </h2>
                <div>
                  <label className="label-text">Department</label>
                  <select
                    className="input-field"
                    value={assignForm.departmentId}
                    onChange={(e) => setAssignForm({ ...assignForm, departmentId: e.target.value })}
                  >
                    {departments.map((d) => (
                      <option key={d._id} value={d._id}>{d.name} ({d.code})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label-text">Field Worker</label>
                  <select
                    className="input-field"
                    value={assignForm.fieldWorkerId}
                    onChange={(e) => setAssignForm({ ...assignForm, fieldWorkerId: e.target.value })}
                  >
                    <option value="">— Select field worker —</option>
                    {workers.map((w) => (
                      <option key={w._id} value={w._id}>
                        {w.name} {w.badgeNumber ? `(${w.badgeNumber})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  className="input-field"
                  placeholder="Assignment note..."
                  value={assignForm.notes}
                  onChange={(e) => setAssignForm({ ...assignForm, notes: e.target.value })}
                />
                <button
                  disabled={busy}
                  onClick={() =>
                    runAction(
                      () =>
                        api
                          .post(`/complaints/${complaint._id}/assign`, {
                            departmentId: assignForm.departmentId || undefined,
                            fieldWorkerId: assignForm.fieldWorkerId || undefined,
                            notes: assignForm.notes,
                          })
                          .then(() => {}),
                      'Assignment saved and personnel notified.'
                    )
                  }
                  className="btn-navy w-full !py-2"
                >
                  Save Assignment
                </button>
              </div>

              <div className="card p-5 space-y-2.5 border-red-200/70">
                <h2 className="text-sm font-bold uppercase tracking-wide text-red-700 flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4" /> Manual Escalation
                </h2>
                <input
                  className="input-field"
                  placeholder="Reason to escalate to administration..."
                  value={escalateReason}
                  onChange={(e) => setEscalateReason(e.target.value)}
                />
                <button
                  disabled={busy || escalateReason.trim().length < 5}
                  onClick={() => {
                    runAction(
                      () => api.post(`/complaints/${complaint._id}/escalate`, { reason: escalateReason }).then(() => {}),
                      'Complaint escalated to administrators.'
                    );
                    setEscalateReason('');
                  }}
                  className="w-full py-2 rounded-lg text-xs font-semibold bg-red-600 text-white hover:bg-red-700 disabled:opacity-50"
                >
                  Escalate Complaint
                </button>
              </div>
            </>
          )}

          {/* Escalation History */}
          {escalations.length > 0 && (
            <div className="card p-5 space-y-2.5">
              <h2 className="text-sm font-bold text-navy-900">Escalation History</h2>
              {escalations.map((esc) => (
                <div key={esc._id} className="text-xs rounded-lg bg-red-50 border border-red-200 p-2.5">
                  <div className="font-bold text-red-800">
                    L{esc.level} — {esc.ruleLabel} ({esc.triggeredBy})
                  </div>
                  <div className="text-red-700 mt-0.5">{esc.reason}</div>
                  <div className="text-[10px] text-red-500 mt-1">
                    {formatDistanceToNow(new Date(esc.createdAt), { addSuffix: true })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Status History Timeline */}
          <div className="card p-5 space-y-3">
            <h2 className="text-sm font-bold text-navy-900">Immutable Status History</h2>
            <div className="space-y-3 border-l-2 border-slate-200 pl-4 ml-1">
              {statusHistory.map((h) => (
                <div key={h._id} className="relative text-xs">
                  <span className="absolute -left-[21px] top-1 w-2.5 h-2.5 rounded-full bg-teal-600 ring-4 ring-white" />
                  <div className="font-bold text-navy-900">
                    {h.fromStatus ? `${h.fromStatus} → ${h.toStatus}` : h.toStatus}
                  </div>
                  <p className="text-slate-600 mt-0.5">{h.explanation}</p>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    {h.changedByName} ({h.changedByRole}) &bull;{' '}
                    {format(new Date(h.createdAt), 'dd MMM yyyy, HH:mm')}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {assignments.length > 0 && (
            <div className="card p-5 space-y-2">
              <h2 className="text-sm font-bold text-navy-900">Assignment Log</h2>
              <div className="space-y-2 text-xs">
                {assignments.map((a) => (
                  <div key={a._id} className="p-2 rounded bg-slate-50 border border-slate-100">
                    <div className="font-semibold text-slate-800 uppercase text-[10px]">
                      {a.assignmentType.replace('_', ' ')} — {a.departmentId?.code}
                    </div>
                    <div className="text-slate-600">{a.notes}</div>
                    {a.fieldWorkerId && <div className="text-teal-700 font-medium">Worker: {a.fieldWorkerId.name}</div>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
