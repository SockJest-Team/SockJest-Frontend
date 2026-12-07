"use client";

/**
 * MapaLeaflet — el mapa interactivo puro (react-leaflet v5 / Leaflet 1.9).
 *
 * Se importa SIEMPRE con `next/dynamic` + `ssr: false` desde LocationPicker
 * porque Leaflet toca `window` al importarse y no puede renderizarse en el
 * servidor (App Router prerenderiza los componentes cliente).
 *
 * - Click en el mapa  → fija/actualiza el punto de envío.
 * - Arrastrar el pin  → ajuste fino de la posición.
 * - Círculo punteado  → radio de cobertura del envío (si está definido).
 * - `vueloA`          → vuela al país/región/ciudad elegido en los dropdowns.
 *
 * Tiles SIN API key (decisión de seguridad y costos): una key viaja en el
 * código del navegador, es pública y cualquiera puede extraerla y consumir
 * tu cuota en silencio. Se usan proveedores abiertos:
 *   - Mapa:     OpenStreetMap (tile.openstreetmap.org)
 *   - Satélite: Esri World Imagery + capa de etiquetas
 * La atribución la pinta el control oficial de Leaflet (requisito de uso
 * de ambos proveedores); no hay tokens, ni cabeceras, ni secretos.
 */

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useState } from "react";
import {
  Circle,
  MapContainer,
  Marker,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";

export interface PuntoMapa {
  lat: number;
  lng: number;
}

export interface VueloMapa {
  centro: [number, number];
  zoom: number;
  /** Contador incremental: fuerza el flyTo aunque el centro no cambie. */
  k: number;
}

export interface MarcadorZona {
  lat: number;
  lng: number;
  /** Etiqueta breve (p.ej. "Antioquia" o "Medellín"). */
  etiqueta?: string;
}

interface PropsMapaLeaflet {
  punto?: PuntoMapa;
  radioMetros?: number;
  centroInicial?: [number, number];
  zoomInicial?: number;
  vueloA?: VueloMapa;
  onPuntoCambio?: (punto: PuntoMapa) => void;
  /** Marcadores adicionales fijos (zonas de envío agregadas a la lista). */
  marcadores?: MarcadorZona[];
}

/** Pin SVG con sombra: evita el bug clásico de los iconos por defecto de Leaflet en bundlers. */
const ICONO_PIN = L.divIcon({
  className: "pin-envio-livebid",
  html: `<div style="position:relative">
           <svg width="34" height="34" viewBox="0 0 24 24" fill="none"
                xmlns="http://www.w3.org/2000/svg" aria-hidden="true"
                style="filter:drop-shadow(0 3px 5px rgba(0,0,0,.35))">
             <path d="M12 22s7-6.1 7-12a7 7 0 1 0-14 0c0 5.9 7 12 7 12z"
                   fill="#14202E" stroke="#ffffff" stroke-width="1.5"/>
             <circle cx="12" cy="10" r="2.7" fill="#fbbf24"/>
           </svg>
         </div>`,
  iconSize: [34, 34],
  iconAnchor: [17, 32],
});

/** Pin pequeño para las zonas de envío agregadas (no arrastrable). */
const ICONO_ZONA = (etiqueta?: string) =>
  L.divIcon({
    className: "pin-zona-livebid",
    html: `<div style="position:relative;text-align:center">
             <svg width="24" height="24" viewBox="0 0 24 24" fill="none"
                  xmlns="http://www.w3.org/2000/svg" aria-hidden="true"
                  style="filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))">
               <path d="M12 22s7-6.1 7-12a7 7 0 1 0-14 0c0 5.9 7 12 7 12z"
                     fill="#fbbf24" stroke="#14202E" stroke-width="1.5"/>
               <circle cx="12" cy="10" r="2.2" fill="#14202E"/>
             </svg>
             ${
               etiqueta
                 ? `<span style="position:absolute;left:50%;transform:translateX(-50%);top:24px;white-space:nowrap;background:#14202E;color:#fff;font-family:monospace;font-size:9px;letter-spacing:.08em;padding:2px 6px;box-shadow:0 1px 3px rgba(0,0,0,.3)">${etiqueta}</span>`
                 : ""
             }
           </div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 22],
  });

function EventosMapa({ onPuntoCambio }: { onPuntoCambio?: (p: PuntoMapa) => void }) {
  useMapEvents({
    click(e) {
      onPuntoCambio?.({ lat: e.latlng.lat, lng: e.latlng.lng });
    },
  });
  return null;
}

function VolarA({ vueloA }: { vueloA?: VueloMapa }) {
  const map = useMap();
  useEffect(() => {
    if (!vueloA) return;
    map.flyTo(vueloA.centro, vueloA.zoom, { duration: 0.9 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vueloA?.k]);
  return null;
}

export default function MapaLeaflet({
  punto,
  radioMetros,
  centroInicial = [4.5709, -74.2973],
  zoomInicial = 5,
  vueloA,
  onPuntoCambio,
  marcadores,
}: PropsMapaLeaflet) {
  const [satelite, setSatelite] = useState(false);

  return (
    <div className="relative h-72 w-full sm:h-80">
      <MapContainer
        center={punto ? [punto.lat, punto.lng] : centroInicial}
        zoom={punto ? 14 : zoomInicial}
        className="h-full w-full cursor-crosshair"
        zoomControl={false}
        scrollWheelZoom
        minZoom={2}
        maxZoom={19}
      >
        {satelite ? (
          <>
            <TileLayer
              url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
              attribution="Esri, Maxar, Earthstar Geographics"
              maxZoom={19}
            />
            <TileLayer
              url="https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}"
              maxZoom={19}
            />
          </>
        ) : (
          <TileLayer
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            maxZoom={19}
          />
        )}

        <EventosMapa onPuntoCambio={onPuntoCambio} />
        <VolarA vueloA={vueloA} />

        {/* Zonas de envío agregadas: pines fijos con etiqueta. */}
        {(marcadores ?? []).map((m, i) => (
          <Marker
            key={`${m.lat},${m.lng},${i}`}
            position={[m.lat, m.lng]}
            icon={ICONO_ZONA(m.etiqueta)}
            interactive={Boolean(m.etiqueta)}
          />
        ))}

        {punto && (
          <Marker
            position={[punto.lat, punto.lng]}
            icon={ICONO_PIN}
            draggable
            zIndexOffset={1000}
            eventHandlers={{
              dragend: (e) => {
                const { lat, lng } = e.target.getLatLng();
                onPuntoCambio?.({ lat, lng });
              },
            }}
          />
        )}

        {punto && radioMetros && radioMetros > 0 && (
          <Circle
            center={[punto.lat, punto.lng]}
            radius={radioMetros}
            pathOptions={{
              color: "#14202E",
              fillColor: "#fbbf24",
              fillOpacity: 0.15,
              weight: 1.5,
              dashArray: "6 6",
            }}
          />
        )}
      </MapContainer>

      {/* Alternar Mapa / Satélite: sin credenciales, sin dependencias extra */}
      <div className="absolute right-2 top-2 z-[1100] flex overflow-hidden rounded-md shadow-md">
        <button
          type="button"
          aria-pressed={!satelite}
          onClick={() => setSatelite(false)}
          className={`px-3 py-1.5 font-mono text-[10px] uppercase tracking-widest transition-colors ${
            satelite
              ? "bg-white/90 text-stone-500 hover:bg-white"
              : "bg-stone-900 text-white"
          }`}
        >
          Mapa
        </button>
        <button
          type="button"
          aria-pressed={satelite}
          onClick={() => setSatelite(true)}
          className={`px-3 py-1.5 font-mono text-[10px] uppercase tracking-widest transition-colors ${
            satelite
              ? "bg-stone-900 text-white"
              : "bg-white/90 text-stone-500 hover:bg-white"
          }`}
        >
          Satélite
        </button>
      </div>
    </div>
  );
}
