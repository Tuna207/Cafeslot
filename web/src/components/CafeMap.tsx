import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { parseLatLng } from '../logic.ts';
import type { Cafe, CafeStatus } from '../types.ts';

const STATUS_HEX: Record<CafeStatus, string> = {
  Xanh: '#059669',
  Vàng: '#D97706',
  Đỏ: '#DC2626',
};

interface CafeMapProps {
  cafes: Cafe[];
  onSelectCafe: (cafe: Cafe) => void;
}

export function CafeMap({ cafes, onSelectCafe }: CafeMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current).setView([21.0025, 105.8448], 15);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    layer.clearLayers();

    cafes.forEach((cafe) => {
      const coords = parseLatLng(cafe.lat_lng);
      if (!coords) return;
      const color = STATUS_HEX[cafe.status];
      const marker = L.circleMarker(coords, {
        radius: 11,
        color: '#FFFFFF',
        weight: 3,
        fillColor: color,
        fillOpacity: 0.95,
      });
      marker.bindTooltip(`${cafe.name} (${cafe.status})`, { direction: 'top', offset: [0, -8] });
      marker.on('click', () => onSelectCafe(cafe));
      marker.addTo(layer);
    });
  }, [cafes, onSelectCafe]);

  return (
    <div className="overflow-hidden rounded-2xl border border-[#E8DFD5] bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFE7DE] px-4 py-2.5 text-xs text-[#6B5B51]">
        <span>Bản đồ khu vực Bách – Kinh – Xây (bấm vào ghim để xem chi tiết quán)</span>
        <div className="flex items-center gap-3 font-medium">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> Xanh
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-600" /> Vàng
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-red-600" /> Đỏ
          </span>
        </div>
      </div>
      <div ref={containerRef} className="h-[460px] w-full z-0" />
    </div>
  );
}
