import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet.markercluster';
import { Complaint, HotspotCell } from '../../types';

interface ComplaintMapProps {
  complaints?: Complaint[];
  hotspots?: HotspotCell[];
  showHotspots?: boolean;
  markerMode?: 'priority' | 'category';
  height?: string;
  center?: [number, number]; // [lat, lng]
  zoom?: number;
  pickerMode?: boolean;
  pickedCoords?: { lat: number; lng: number } | null;
  onPickCoords?: (coords: { lat: number; lng: number }) => void;
  onSelectComplaint?: (complaintId: string) => void;
}

const PRIORITY_COLORS: Record<string, string> = {
  Critical: '#DC2626',
  High: '#EA580C',
  Medium: '#D97706',
  Low: '#059669',
};

function createPinIcon(color: string, label?: string, pulse = false) {
  const pulseRing = pulse
    ? `<span style="position:absolute;inset:-5px;border-radius:9999px;background:${color};opacity:0.28;animation:ping 1.8s cubic-bezier(0,0,0.2,1) infinite;"></span>`
    : '';
  return L.divIcon({
    className: 'civicshield-pin',
    html: `<div style="position:relative;width:24px;height:24px;display:flex;align-items:center;justify-content:center;">
      ${pulseRing}
      <div style="width:20px;height:20px;border-radius:9999px;background:${color};border:2.5px solid #ffffff;box-shadow:0 3px 8px rgba(11,31,58,0.35);display:flex;align-items:center;justify-content:center;color:#fff;font-size:10px;font-weight:700;">
        ${label || ''}
      </div>
    </div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    popupAnchor: [0, -12],
  });
}

export function ComplaintMap({
  complaints = [],
  hotspots = [],
  showHotspots = false,
  markerMode = 'priority',
  height = '440px',
  center = [22.5937, 78.9629],
  zoom = 5,
  pickerMode = false,
  pickedCoords = null,
  onPickCoords,
  onSelectComplaint,
}: ComplaintMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const clusterGroupRef = useRef<L.MarkerClusterGroup | null>(null);
  const hotspotLayerRef = useRef<L.LayerGroup | null>(null);
  const pickerMarkerRef = useRef<L.Marker | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center,
      zoom,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors | CivicShield GIS',
      maxZoom: 19,
    }).addTo(map);

    hotspotLayerRef.current = L.layerGroup().addTo(map);
    const cluster = (L as unknown as { markerClusterGroup: (opts?: Record<string, unknown>) => L.MarkerClusterGroup }).markerClusterGroup({
      showCoverageOnHover: false,
      maxClusterRadius: 48,
      spiderfyOnMaxZoom: true,
    });
    clusterGroupRef.current = cluster;
    map.addLayer(cluster);

    mapRef.current = map;

    if (pickerMode && onPickCoords) {
      map.on('click', (e: L.LeafletMouseEvent) => {
        onPickCoords({
          lat: Number(e.latlng.lat.toFixed(6)),
          lng: Number(e.latlng.lng.toFixed(6)),
        });
      });
    }

    setTimeout(() => map.invalidateSize(), 150);

    return () => {
      map.remove();
      mapRef.current = null;
      clusterGroupRef.current = null;
      hotspotLayerRef.current = null;
      pickerMarkerRef.current = null;
    };
  }, []);

  // Re-center map smoothly when parent passes a new center/zoom (e.g., All-India city search)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.flyTo(center, zoom, { duration: 0.7 });
  }, [center[0], center[1], zoom]);

  // Update picker pin
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !pickerMode) return;
    if (pickedCoords) {
      if (!pickerMarkerRef.current) {
        const icon = createPinIcon('#059669', '★', true);
        pickerMarkerRef.current = L.marker([pickedCoords.lat, pickedCoords.lng], {
          icon,
          draggable: true,
        }).addTo(map);
        pickerMarkerRef.current.on('dragend', () => {
          const pos = pickerMarkerRef.current?.getLatLng();
          if (pos && onPickCoords) {
            onPickCoords({
              lat: Number(pos.lat.toFixed(6)),
              lng: Number(pos.lng.toFixed(6)),
            });
          }
        });
      } else {
        pickerMarkerRef.current.setLatLng([pickedCoords.lat, pickedCoords.lng]);
      }
      map.panTo([pickedCoords.lat, pickedCoords.lng], { animate: true });
    }
  }, [pickedCoords?.lat, pickedCoords?.lng, pickerMode]);

  // Update complaint markers
  useEffect(() => {
    const cluster = clusterGroupRef.current;
    const map = mapRef.current;
    if (!cluster || !map) return;

    cluster.clearLayers();
    if (pickerMode) return;

    const bounds: [number, number][] = [];

    for (const c of complaints) {
      if (!c.location?.coordinates) continue;
      const [lng, lat] = c.location.coordinates;
      bounds.push([lat, lng]);

      const catColor = (c.categoryId as { color?: string })?.color || '#059669';
      const prioColor = PRIORITY_COLORS[c.priority] || '#059669';
      const pinColor = markerMode === 'category' ? catColor : prioColor;
      const isCrit = c.priority === 'Critical' && c.status !== 'Resolved';

      const marker = L.marker([lat, lng], {
        icon: createPinIcon(pinColor, c.status === 'Resolved' ? '✓' : '', isCrit),
      });

      const catName = (c.categoryId as { name?: string })?.name || 'Infrastructure';
      const deptName = (c.departmentId as { name?: string })?.name || '';
      const detailUrl = `/complaints/${c._id}`;

      marker.bindPopup(`
        <div style="min-width:220px;font-family:Inter,sans-serif;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;">
            <span style="font-size:11px;font-weight:700;color:#475569;">${c.trackingNumber}</span>
            <span style="font-size:10px;font-weight:700;padding:2px 7px;border-radius:999px;background:${prioColor};color:#fff;">${c.priority}</span>
          </div>
          <div style="font-size:13px;font-weight:700;color:#0A2E22;margin-bottom:4px;line-height:1.3;">${c.title}</div>
          <div style="font-size:11px;color:#475569;margin-bottom:6px;">
            <div><strong>Category:</strong> ${catName}</div>
            <div><strong>Status:</strong> ${c.status} &bull; <strong>Risk:</strong> ${c.riskScore}/100</div>
            <div><strong>Ward:</strong> ${c.ward}</div>
            ${deptName ? `<div><strong>Dept:</strong> ${deptName}</div>` : ''}
          </div>
          <a href="${detailUrl}" style="display:inline-block;margin-top:4px;font-size:11px;font-weight:600;color:#059669;text-decoration:none;">View full dossier &rarr;</a>
        </div>
      `);

      if (onSelectComplaint) {
        marker.on('click', () => onSelectComplaint(c._id));
      }

      cluster.addLayer(marker);
    }

    if (bounds.length === 1) {
      map.setView(bounds[0], Math.max(zoom, 15));
    } else if (bounds.length > 1 && complaints.length <= 40) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 14 });
    }
  }, [complaints, markerMode, pickerMode]);

  // Update hotspot overlays
  useEffect(() => {
    const layer = hotspotLayerRef.current;
    if (!layer) return;
    layer.clearLayers();
    if (!showHotspots || !hotspots.length) return;

    for (const h of hotspots) {
      const color = h.intensity === 'high' ? '#DC2626' : h.intensity === 'elevated' ? '#EA580C' : '#0284C7';
      const radius = Math.min(1200, Math.max(350, h.count * 180));
      const circle = L.circle([h.lat, h.lng], {
        color,
        fillColor: color,
        fillOpacity: h.isHotspot ? 0.24 : 0.1,
        weight: h.isHotspot ? 2 : 1,
        dashArray: h.isHotspot ? undefined : '4 4',
        radius,
      });
      circle.bindTooltip(
        `<div style="font-family:Inter,sans-serif;font-size:11px;">
          <strong>${h.isHotspot ? 'HOTSPOT ZONE' : 'Activity Cluster'}</strong><br/>
          ${h.topWard}<br/>
          Reports: ${h.count} (${h.openCount} open)<br/>
          Avg Risk: ${h.avgRisk}/100 &bull; z=${h.zScore}<br/>
          Primary: ${h.topCategory}
        </div>`,
        { direction: 'top' }
      );
      layer.addLayer(circle);
    }
  }, [hotspots, showHotspots]);

  return (
    <div
      ref={containerRef}
      style={{ height }}
      className="w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-100"
    />
  );
}
