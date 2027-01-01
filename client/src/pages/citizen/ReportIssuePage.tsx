import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Compass,
  MapPin,
  Search,
  Send,
  Building2,
} from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api';
import { CategoryRef, DepartmentRef, WARDS } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { ComplaintMap } from '../../components/map/ComplaintMap';

const INDIA_CITIES: Array<{ label: string; state: string; lat: number; lng: number }> = [
  { label: 'All India', state: 'India', lat: 22.5937, lng: 78.9629 },
  { label: 'Mumbai', state: 'Maharashtra', lat: 19.076, lng: 72.8777 },
  { label: 'Delhi NCR', state: 'Delhi', lat: 28.6139, lng: 77.209 },
  { label: 'Bengaluru', state: 'Karnataka', lat: 12.9716, lng: 77.5946 },
  { label: 'Ahmedabad', state: 'Gujarat', lat: 23.0225, lng: 72.5714 },
  { label: 'Surat', state: 'Gujarat', lat: 21.1702, lng: 72.8311 },
  { label: 'Pune', state: 'Maharashtra', lat: 18.5204, lng: 73.8567 },
  { label: 'Hyderabad', state: 'Telangana', lat: 17.385, lng: 78.4867 },
  { label: 'Chennai', state: 'Tamil Nadu', lat: 13.0827, lng: 80.2707 },
  { label: 'Kolkata', state: 'West Bengal', lat: 22.5726, lng: 88.3639 },
  { label: 'Jaipur', state: 'Rajasthan', lat: 26.9124, lng: 75.7873 },
  { label: 'Lucknow', state: 'Uttar Pradesh', lat: 26.8467, lng: 80.9462 },
  { label: 'Kochi', state: 'Kerala', lat: 9.9312, lng: 76.2673 },
];

export function ReportIssuePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [categories, setCategories] = useState<CategoryRef[]>([]);
  const [selectedCoords, setSelectedCoords] = useState<{ lat: number; lng: number }>({
    lat: 22.5937,
    lng: 78.9629,
  });
  const [mapView, setMapView] = useState<{ center: [number, number]; zoom: number }>({
    center: [22.5937, 78.9629],
    zoom: 5,
  });
  const [locationQuery, setLocationQuery] = useState('');
  const [searchingLocation, setSearchingLocation] = useState(false);
  const [searchMessage, setSearchMessage] = useState('');
  const [searchResults, setSearchResults] = useState<Array<{ display_name: string; lat: string; lon: string }>>([]);
  const [photos, setPhotos] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    title: '',
    description: '',
    categoryId: '',
    address: '',
    ward: user?.ward || '',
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

  const reverseGeocode = async (lat: number, lng: number) => {
    try {
      const resp = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=16&addressdetails=1`
      );
      if (!resp.ok) return;
      const data = await resp.json();
      if (data?.display_name) {
        const addr = data.address || {};
        const city = addr.city || addr.town || addr.village || addr.county || addr.state_district || '';
        const state = addr.state || '';
        const area = addr.suburb || addr.neighbourhood || '';
        const wardLabel = [area, city, state].filter(Boolean).join(', ');
        setForm((prev) => ({
          ...prev,
          address: data.display_name.slice(0, 220),
          ward: wardLabel || prev.ward,
        }));
      }
    } catch {
      // Ignore reverse geocode failure silently; manual input still works
    }
  };

  const handlePickCoords = (coords: { lat: number; lng: number }) => {
    setSelectedCoords(coords);
    reverseGeocode(coords.lat, coords.lng);
  };

  const handleSearchIndia = async () => {
    const q = locationQuery.trim();
    if (!q) return;
    setSearchingLocation(true);
    setSearchMessage('');
    setSearchResults([]);
    try {
      const resp = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&countrycodes=in&limit=5&q=${encodeURIComponent(q)}`
      );
      if (!resp.ok) throw new Error('Search service unavailable');
      const items = (await resp.json()) as Array<{ display_name: string; lat: string; lon: string }>;
      if (!items.length) {
        setSearchMessage('Koi matching location India mein nahi mili. City/PIN code try karo.');
      } else {
        setSearchResults(items);
        if (items.length === 1) {
          selectSearchResult(items[0]);
        }
      }
    } catch {
      setSearchMessage('Location search abhi unreachable hai — map par click karke ya city button se pin set karo.');
    } finally {
      setSearchingLocation(false);
    }
  };

  const selectSearchResult = (item: { display_name: string; lat: string; lon: string }) => {
    const lat = Number(parseFloat(item.lat).toFixed(6));
    const lng = Number(parseFloat(item.lon).toFixed(6));
    setSelectedCoords({ lat, lng });
    setMapView({ center: [lat, lng], zoom: 13 });
    setSearchResults([]);
    setLocationQuery(item.display_name);
    const parts = item.display_name.split(',').map((s) => s.trim()).filter(Boolean);
    const shortWard = parts.slice(0, 3).join(', ');
    setForm((prev) => ({
      ...prev,
      address: item.display_name.slice(0, 220),
      ward: shortWard || prev.ward,
    }));
  };

  const jumpToCity = (city: { label: string; state: string; lat: number; lng: number }) => {
    const isAllIndia = city.label === 'All India';
    setSelectedCoords({ lat: city.lat, lng: city.lng });
    setMapView({ center: [city.lat, city.lng], zoom: isAllIndia ? 5 : 12 });
    setSearchResults([]);
    setSearchMessage('');
    if (!isAllIndia) {
      setForm((prev) => ({
        ...prev,
        ward: `${city.label}, ${city.state}`,
      }));
    }
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setSelectedCoords({ lat, lng });
        setMapView({ center: [lat, lng], zoom: 15 });
        reverseGeocode(lat, lng);
      },
      () => {
        setError('Unable to access browser GPS. Search any city in India or click on the map.');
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
              Pure India mein kahin bhi search karo, city choose karo, GPS use karo, ya map par click/drag karke exact pin set karo.
            </p>

            {/* All-India Search Box */}
            <div className="space-y-2">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    className="input-field !pl-9 !py-2 text-xs"
                    placeholder="Search any city, area, or PIN code in India (e.g., Surat, Jaipur, Bandra)..."
                    value={locationQuery}
                    onChange={(e) => setLocationQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSearchIndia();
                      }
                    }}
                  />
                </div>
                <button
                  type="button"
                  onClick={handleSearchIndia}
                  disabled={searchingLocation}
                  className="btn-primary !py-2 !px-3.5 !text-xs shrink-0"
                >
                  {searchingLocation ? 'Finding...' : 'Search'}
                </button>
              </div>
              {searchMessage && <p className="text-[11px] text-amber-700">{searchMessage}</p>}
              {searchResults.length > 0 && (
                <div className="rounded-lg border border-slate-200 bg-white divide-y divide-slate-100 max-h-40 overflow-y-auto shadow-sm">
                  {searchResults.map((r, i) => (
                    <button
                      key={`${r.lat}-${r.lon}-${i}`}
                      type="button"
                      onClick={() => selectSearchResult(r)}
                      className="w-full text-left px-3 py-2 text-xs text-slate-700 hover:bg-teal-50 hover:text-teal-800 transition"
                    >
                      {r.display_name}
                    </button>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {INDIA_CITIES.map((c) => (
                  <button
                    key={c.label}
                    type="button"
                    onClick={() => jumpToCity(c)}
                    className="px-2 py-1 rounded-md text-[11px] font-medium border border-slate-200 bg-slate-50 text-slate-700 hover:bg-teal-50 hover:border-teal-300 hover:text-teal-800 transition"
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            <ComplaintMap
              pickerMode
              center={mapView.center}
              zoom={mapView.zoom}
              pickedCoords={selectedCoords}
              onPickCoords={handlePickCoords}
              height="300px"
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
              <label className="label-text">City / State / Ward *</label>
              <input
                type="text"
                required
                minLength={2}
                list="india-location-suggestions"
                className="input-field"
                placeholder="e.g., Surat, Gujarat or Bandra West, Mumbai"
                value={form.ward}
                onChange={(e) => setForm({ ...form, ward: e.target.value })}
              />
              <datalist id="india-location-suggestions">
                {INDIA_CITIES.filter((c) => c.label !== 'All India').map((c) => (
                  <option key={c.label} value={`${c.label}, ${c.state}`} />
                ))}
                {WARDS.map((w) => (
                  <option key={w} value={w} />
                ))}
              </datalist>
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
