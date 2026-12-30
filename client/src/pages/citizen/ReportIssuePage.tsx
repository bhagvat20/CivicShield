import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Compass,
  MapPin,
  Send,
  Building2,
} from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api';
import { CategoryRef, DepartmentRef, WARDS } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { ComplaintMap } from '../../components/map/ComplaintMap';

export function ReportIssuePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [categories, setCategories] = useState<CategoryRef[]>([]);
  const [selectedCoords, setSelectedCoords] = useState<{ lat: number; lng: number }>({
    lat: 12.9716,
    lng: 77.619,
  });
  const [photos, setPhotos] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    title: '',
    description: '',
    categoryId: '',
    address: '',
    ward: user?.ward || WARDS[0],
    landmark: '',
    incidentDate: new Date().toISOString().slice(0, 10),
    contactPhone: user?.phone || '',
    contactEmail: user?.email || '',
    severity: 3,
    publicSafetyImpact: 3,
    affectedPeopleCount: 50,
    locationSensitivity: 3,
  });

  useEffect(() => {
    api.get('/categories').then((res) => {
      const list = (res.data.data || []).filter((c: CategoryRef) => c.isActive);
      setCategories(list);
      if (list.length) {
        setForm((prev) => ({ ...prev, categoryId: list[0]._id }));
      }
    });
  }, []);

  const selectedCategory = categories.find((c) => c._id === form.categoryId);
  const routedDept =
    selectedCategory && typeof selectedCategory.defaultDepartmentId === 'object'
      ? (selectedCategory.defaultDepartmentId as DepartmentRef)
      : null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 5);
    setPhotos(files);
    setPreviews(files.map((f) => URL.createObjectURL(f)));
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setSelectedCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
      },
      () => {
        setError('Unable to access browser GPS. Click on the map to set the issue location.');
      }
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, String(v)));
      fd.append('lat', String(selectedCoords.lat));
      fd.append('lng', String(selectedCoords.lng));
      photos.forEach((file) => fd.append('photos', file));

      const res = await api.post('/complaints', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      navigate(`/complaints/${res.data.data._id}`);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to submit complaint'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">Report a Civic Infrastructure Issue</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Your report is automatically routed, scored for public safety risk, and checked against nearby duplicates.
        </p>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-5">
          <div className="card p-5 space-y-4">
            <h2 className="text-sm font-bold uppercase tracking-wide text-navy-900">
              1. Issue Details
            </h2>

            <div>
              <label className="label-text">Complaint Title *</label>
              <input
                required
                minLength={5}
                className="input-field"
                placeholder="e.g., Deep pothole near metro gate creating skid hazard"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="label-text">Category *</label>
                <select
                  required
                  className="input-field"
                  value={form.categoryId}
                  onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                >
                  {categories.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label-text">Incident Date *</label>
                <input
                  type="date"
                  required
                  className="input-field"
                  value={form.incidentDate}
                  onChange={(e) => setForm({ ...form, incidentDate: e.target.value })}
                />
              </div>
            </div>

            {routedDept && (
              <div className="rounded-lg bg-teal-50 border border-teal-200 px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-teal-800">
                <Building2 className="w-4 h-4 shrink-0 text-teal-600" />
                <span>
                  Auto-Routing Preview: This report will be dispatched to{' '}
                  <strong>{routedDept.name}</strong> ({routedDept.code}).
                </span>
              </div>
            )}

            <div>
              <label className="label-text">Detailed Description *</label>
              <textarea
                required
                minLength={10}
                rows={4}
                className="input-field"
                placeholder="Describe exact dimensions, hazard impact, duration, and visibility conditions..."
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>
          </div>

          {/* Risk Factors (feeds transparent scoring engine) */}
          <div className="card p-5 space-y-4">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wide text-navy-900">
                2. Severity &amp; Public Safety Impact
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Used by the deterministic Risk Scoring Engine to calculate your complaint priority.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="label-text flex justify-between">
                  <span>Damage Severity</span>
                  <span className="text-teal-700 font-bold">{form.severity}/5</span>
                </label>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={form.severity}
                  onChange={(e) => setForm({ ...form, severity: Number(e.target.value) })}
                  className="w-full accent-teal-600"
                />
              </div>
              <div>
                <label className="label-text flex justify-between">
                  <span>Public Safety Hazard</span>
                  <span className="text-teal-700 font-bold">{form.publicSafetyImpact}/5</span>
                </label>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={form.publicSafetyImpact}
                  onChange={(e) => setForm({ ...form, publicSafetyImpact: Number(e.target.value) })}
                  className="w-full accent-teal-600"
                />
              </div>
              <div>
                <label className="label-text">Est. People Affected</label>
                <input
                  type="number"
                  min={1}
                  max={1000000}
                  className="input-field tabular-nums"
                  value={form.affectedPeopleCount}
                  onChange={(e) =>
                    setForm({ ...form, affectedPeopleCount: Number(e.target.value || 1) })
                  }
                />
              </div>
              <div>
                <label className="label-text">Location Sensitivity</label>
                <select
                  className="input-field"
                  value={form.locationSensitivity}
                  onChange={(e) =>
                    setForm({ ...form, locationSensitivity: Number(e.target.value) })
                  }
                >
                  <option value={1}>1 — Low / Remote area</option>
                  <option value={2}>2 — Residential lane</option>
                  <option value={3}>3 — Commercial / Market zone</option>
                  <option value={4}>4 — Major road / Transit hub</option>
                  <option value={5}>5 — Hospital / School / Critical zone</option>
                </select>
              </div>
            </div>
          </div>

          {/* Evidence Upload */}
          <div className="card p-5 space-y-3">
            <h2 className="text-sm font-bold uppercase tracking-wide text-navy-900">
              3. Evidence Photographs (Optional, up to 5)
            </h2>
            <label className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-6 cursor-pointer hover:border-teal-500 transition">
              <Camera className="w-6 h-6 text-slate-500 mb-1.5" />
              <span className="text-sm font-medium text-slate-700">
                Click to attach JPEG, PNG, or WebP photos
              </span>
              <span className="text-xs text-slate-400 mt-0.5">
                Max 5MB per photo &bull; SHA-256 locked upon upload
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                multiple
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
            {previews.length > 0 && (
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 pt-2">
                {previews.map((src, i) => (
                  <div key={src} className="relative rounded-lg overflow-hidden border border-slate-200 aspect-square">
                    <img src={src} alt={`Evidence ${i + 1}`} className="w-full h-full object-cover" />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Location Picker + Contact */}
        <div className="lg:col-span-5 space-y-5">
          <div className="card p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold uppercase tracking-wide text-navy-900 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-teal-600" /> 4. Pin Exact Location
              </h2>
              <button
                type="button"
                onClick={handleUseMyLocation}
                className="text-xs font-semibold text-teal-600 hover:text-teal-700 inline-flex items-center gap-1"
              >
                <Compass className="w-3.5 h-3.5" /> Use GPS
              </button>
            </div>

            <p className="text-xs text-slate-500">
              Click on the map or drag the pin to capture exact issue coordinates.
            </p>

            <ComplaintMap
              pickerMode
              pickedCoords={selectedCoords}
              onPickCoords={setSelectedCoords}
              height="280px"
            />

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label-text">Latitude</label>
                <input
                  type="number"
                  step="0.000001"
                  required
                  className="input-field tabular-nums"
                  value={selectedCoords.lat}
                  onChange={(e) =>
                    setSelectedCoords({ ...selectedCoords, lat: Number(e.target.value) })
                  }
                />
              </div>
              <div>
                <label className="label-text">Longitude</label>
                <input
                  type="number"
                  step="0.000001"
                  required
                  className="input-field tabular-nums"
                  value={selectedCoords.lng}
                  onChange={(e) =>
                    setSelectedCoords({ ...selectedCoords, lng: Number(e.target.value) })
                  }
                />
              </div>
            </div>

            <div>
              <label className="label-text">Ward / Zone *</label>
              <select
                required
                className="input-field"
                value={form.ward}
                onChange={(e) => setForm({ ...form, ward: e.target.value })}
              >
                {WARDS.map((w) => (
                  <option key={w} value={w}>{w}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="label-text">Street Address *</label>
              <input
                required
                minLength={5}
                className="input-field"
                placeholder="Street name, cross road, building..."
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
              />
            </div>

            <div>
              <label className="label-text">Nearby Landmark</label>
              <input
                className="input-field"
                placeholder="Metro gate, school, bus stop..."
                value={form.landmark}
                onChange={(e) => setForm({ ...form, landmark: e.target.value })}
              />
            </div>
          </div>

          <div className="card p-5 space-y-4">
            <h2 className="text-sm font-bold uppercase tracking-wide text-navy-900">
              5. Contact Details
            </h2>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="label-text">Phone</label>
                <input
                  className="input-field"
                  value={form.contactPhone}
                  onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
                />
              </div>
              <div>
                <label className="label-text">Email</label>
                <input
                  type="email"
                  className="input-field"
                  value={form.contactEmail}
                  onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
                />
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
              <span>
                Your contact information is strictly protected and visible only to assigned
                department officers and administrators.
              </span>
            </div>
            <button type="submit" disabled={submitting} className="btn-primary w-full !py-3">
              <Send className="w-4 h-4" />
              {submitting ? 'Submitting & Analyzing Risk...' : 'Submit Civic Complaint'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
