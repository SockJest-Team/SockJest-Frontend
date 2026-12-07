"use client";

/**
 * AlcanceEnvioPicker — el selector de alcance de envío al publicar un lote.
 *
 * Tres modos (los tres "tipos de opciones" pedidos):
 *   1. Internacional     → no se especifican puntos: se puede recibir en
 *                          cualquier país del mundo.
 *   2. Nacional · todo    → se elige UN país; se envía a todo su territorio.
 *   3. Nacional · regiones→ se elige UN país y se agregan las zonas
 *                          concretas (departamentos enteros o municipios).
 *
 * Cada zona agregada aparece como un chip con el icono de ubicación y como
 * un pin en el mapa (que vuela hasta ella). La lista viaja al backend en
 * `alcanceEnvio` y es el backend quien vuelve a validar todo al crear la
 * subasta y al definir el envío del ganador.
 *
 * Es un componente controlado: `value`/`onChange` vía react-hook-form
 * Controller (igual que hacía LocationPicker).
 */

import { useEffect, useMemo, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { toast } from "sonner";
import {
  cargarPaises,
  cargarRegiones,
  cargarCiudades,
  type PaisMundo,
  type RegionMundo,
  type CiudadMundo,
} from "../data/ubicacionesMundo";
import type { AlcanceEnvioForm, TipoAlcanceEnvio, ZonaEnvio } from "../types";

const MapaLeaflet = dynamic(() => import("./MapaLeaflet"), { ssr: false });

/** Icono de "ubicación actual" (mira de GPS) para los chips de zonas. */
function IconoUbicacionActual({ className = "w-3.5 h-3.5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="7" />
      <circle cx="12" cy="12" r="2.5" fill="currentColor" stroke="none" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
    </svg>
  );
}

interface PropsAlcanceEnvioPicker {
  value: AlcanceEnvioForm;
  onChange: (valor: AlcanceEnvioForm) => void;
  error?: string;
}

const CLASES_INPUT =
  "w-full bg-stone-50 border border-stone-200 px-4 py-3 text-stone-900 text-sm " +
  "focus:outline-none focus:border-stone-900 transition-colors rounded-none cursor-pointer";

const OPCIONES: {
  id: TipoAlcanceEnvio;
  titulo: string;
  desc: string;
  icono: ReactNode;
}[] = [
  {
    id: "Internacional",
    titulo: "Internacional",
    desc: "Cualquier país del mundo — sin puntos que especificar",
    icono: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="w-6 h-6" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9S14.5 18.3 12 21M12 3c-2.5 2.7-3.8 5.7-3.8 9s1.3 6.3 3.8 9" />
      </svg>
    ),
  },
  {
    id: "NacionalTodo",
    titulo: "Nacional · todo el país",
    desc: "Solo dentro del país que selecciones",
    icono: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="w-6 h-6" aria-hidden="true">
        <path d="M12 21s-7-5.6-7-11a7 7 0 1 1 14 0c0 5.4-7 11-7 11z" />
        <circle cx="12" cy="10" r="2.5" />
      </svg>
    ),
  },
  {
    id: "NacionalRegiones",
    titulo: "Nacional · regiones",
    desc: "Solo departamentos o municipios que agregues a la lista",
    icono: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="w-6 h-6" aria-hidden="true">
        <path d="M9 4 4 6v15l5-2 6 2 5-2V4l-5 2-6-2z" />
        <path d="M9 4v15M15 6v15" />
      </svg>
    ),
  },
];

export function AlcanceEnvioPicker({
  value,
  onChange,
  error,
}: PropsAlcanceEnvioPicker) {
  const [paises, setPaises] = useState<PaisMundo[]>([]);
  const [regiones, setRegiones] = useState<RegionMundo[]>([]);
  const [ciudades, setCiudades] = useState<CiudadMundo[]>([]);
  const [regionSel, setRegionSel] = useState("");
  const [ciudadSel, setCiudadSel] = useState("");
  const [vuelo, setVuelo] = useState({
    centro: [4.5709, -74.2973] as [number, number],
    zoom: 5,
    k: 0,
  });

  const esNacional = value.alcance !== "Internacional";

  // Países una sola vez por sesión (12 KB, cacheados por módulo).
  useEffect(() => {
    cargarPaises()
      .then(setPaises)
      .catch(() => toast.error("No se pudo cargar la lista de países"));
  }, []);

  const paisActual = useMemo(
    () => paises.find((p) => p.nombre === value.pais),
    [paises, value.pais],
  );

  // Regiones y ciudades del país elegido (solo bajo demanda, cacheadas).
  useEffect(() => {
    if (!esNacional || !paisActual) {
      setRegiones([]);
      setCiudades([]);
      return;
    }
    setRegionSel("");
    setCiudadSel("");
    cargarRegiones(paisActual.iso)
      .then(setRegiones)
      .catch(() => toast.error("No se pudo cargar las regiones del país"));
    cargarCiudades(paisActual.iso)
      .then(setCiudades)
      .catch(() => setCiudades([]));
    setVuelo((v) => ({
      centro: [paisActual.lat, paisActual.lng],
      zoom: paisActual.zoom,
      k: v.k + 1,
    }));
  }, [esNacional, paisActual]);

  const ciudadesDeLaRegion = useMemo(
    () => ciudades.filter((c) => c.codigoRegion === regionSel),
    [ciudades, regionSel],
  );

  function elegirAlcance(alcance: TipoAlcanceEnvio) {
    onChange({
      ...value,
      alcance,
      // Al entrar por primera vez a un modo nacional, Colombia por defecto.
      ...(esNacionalEntrada(alcance) && !value.pais ? { pais: "Colombia" } : {}),
    });
  }

  function esNacionalEntrada(a: TipoAlcanceEnvio) {
    return a !== "Internacional";
  }

  function cambiarPais(pais: string) {
    // Cambiar de país invalida las zonas ya agregadas: se reinician.
    onChange({ ...value, pais, zonas: [] });
  }

  function agregarZona() {
    const region = regiones.find((r) => r.codigo === regionSel);
    if (!region) {
      toast.error("Selecciona un departamento o región primero.");
      return;
    }

    let nueva: ZonaEnvio;
    if (!ciudadSel) {
      // Sin ciudad elegida → el departamento completo.
      nueva = {
        tipo: "Region",
        codigo: region.codigo,
        nombre: region.nombre,
        lat: region.lat,
        lng: region.lng,
      };
    } else {
      const ciudad = ciudadesDeLaRegion.find((c) => c.nombre === ciudadSel);
      if (!ciudad) {
        toast.error("Selecciona una ciudad válida.");
        return;
      }
      nueva = {
        tipo: "Ciudad",
        codigo: `${region.codigo}:${ciudad.nombre}`,
        nombre: `${ciudad.nombre} (${region.nombre})`,
        lat: ciudad.lat,
        lng: ciudad.lng,
      };
    }

    if (value.zonas.some((z) => z.codigo === nueva.codigo && z.tipo === nueva.tipo)) {
      toast("Esa zona ya está en la lista.");
      return;
    }

    onChange({ ...value, zonas: [...value.zonas, nueva] });
    setVuelo((v) => ({
      centro: [nueva.lat ?? 0, nueva.lng ?? 0],
      zoom: nueva.tipo === "Ciudad" ? 11 : 8,
      k: v.k + 1,
    }));
    setCiudadSel("");
  }

  function quitarZona(zona: ZonaEnvio) {
    onChange({ ...value, zonas: value.zonas.filter((z) => z !== zona) });
  }

  return (
    <fieldset className="border border-stone-200 p-5 space-y-4">
      <legend className="px-2 -ml-2 text-[11px] font-mono uppercase tracking-widest text-stone-500">
        Alcance de envío del lote
      </legend>

      {/* Los tres modos */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {OPCIONES.map((op) => {
          const activo = value.alcance === op.id;
          return (
            <button
              key={op.id}
              type="button"
              aria-pressed={activo}
              onClick={() => elegirAlcance(op.id)}
              className={`p-4 text-left border transition-all cursor-pointer flex flex-col gap-2 ${
                activo
                  ? "border-stone-900 bg-stone-900 text-white shadow-sm"
                  : "border-stone-200 bg-stone-50 text-stone-800 hover:border-stone-400"
              }`}
            >
              <span className={activo ? "text-amber-400" : "text-stone-400"}>
                {op.icono}
              </span>
              <span className="font-mono text-[11px] uppercase tracking-wider font-semibold leading-snug">
                {op.titulo}
              </span>
              <span
                className={`text-[10px] font-light leading-snug ${
                  activo ? "text-stone-300" : "text-stone-500"
                }`}
              >
                {op.desc}
              </span>
            </button>
          );
        })}
      </div>

      {/* País de envío (solo modos nacionales) */}
      {esNacional && (
        <div>
          <label className="block text-[11px] font-mono uppercase tracking-widest text-stone-600 mb-2">
            País al que se puede enviar *
          </label>
          <select
            value={value.pais ?? ""}
            onChange={(e) => cambiarPais(e.target.value)}
            className={CLASES_INPUT}
          >
            <option value="">Selecciona un país…</option>
            {paises.map((p) => (
              <option key={p.iso} value={p.nombre}>
                {p.bandera} {p.nombre}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Selector de zonas (solo NacionalRegiones) */}
      {value.alcance === "NacionalRegiones" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-mono uppercase tracking-widest text-stone-600 mb-2">
                Departamento / región
              </label>
              <select
                value={regionSel}
                onChange={(e) => {
                  setRegionSel(e.target.value);
                  setCiudadSel("");
                }}
                className={CLASES_INPUT}
              >
                <option value="">Selecciona…</option>
                {regiones.map((r) => (
                  <option key={r.codigo} value={r.codigo}>
                    {r.nombre}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-mono uppercase tracking-widest text-stone-600 mb-2">
                Ciudad / municipio
              </label>
              <select
                value={ciudadSel}
                onChange={(e) => setCiudadSel(e.target.value)}
                disabled={!regionSel}
                className={`${CLASES_INPUT} disabled:opacity-50 disabled:cursor-not-allowed`}
              >
                <option value="">Todo el departamento</option>
                {ciudadesDeLaRegion.map((c) => (
                  <option key={c.nombre} value={c.nombre}>
                    {c.nombre}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="button"
            onClick={agregarZona}
            disabled={!regionSel}
            className="w-full sm:w-auto px-6 py-3 border border-stone-300 text-stone-700
                       font-mono text-[11px] uppercase tracking-widest hover:border-stone-900
                       hover:text-stone-900 transition-colors cursor-pointer
                       disabled:opacity-40 disabled:cursor-not-allowed"
          >
            + Agregar a la lista
          </button>

          {/* Chips de zonas agregadas (icono de ubicación actual) */}
          {value.zonas.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {value.zonas.map((z) => (
                <span
                  key={`${z.tipo}:${z.codigo}`}
                  className="inline-flex items-center gap-1.5 bg-stone-900 text-white
                             pl-2.5 pr-1.5 py-1.5 text-xs"
                >
                  <IconoUbicacionActual className="w-3.5 h-3.5 text-amber-400" />
                  <span className="font-light">{z.nombre}</span>
                  <span className="font-mono text-[9px] uppercase tracking-wider text-stone-400">
                    {z.tipo === "Region" ? "Dpto." : "Ciudad"}
                  </span>
                  <button
                    type="button"
                    onClick={() => quitarZona(z)}
                    aria-label={`Quitar ${z.nombre}`}
                    className="ml-1 w-5 h-5 grid place-items-center rounded-full
                               hover:bg-white/15 text-stone-400 hover:text-white
                               transition-colors cursor-pointer text-sm leading-none"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}

          {/* Mapa con las zonas agregadas */}
          <div className="relative overflow-hidden rounded-lg border border-stone-200">
            <MapaLeaflet
              centroInicial={
                paisActual
                  ? [paisActual.lat, paisActual.lng]
                  : [4.5709, -74.2973]
              }
              zoomInicial={paisActual?.zoom ?? 5}
              vueloA={vuelo}
              marcadores={value.zonas
                .filter((z) => z.lat !== undefined && z.lng !== undefined)
                .map((z) => ({
                  lat: z.lat as number,
                  lng: z.lng as number,
                  etiqueta:
                    z.tipo === "Region"
                      ? z.nombre
                      : z.nombre.split(" (")[0],
                }))}
            />
          </div>

          <p className="text-[10px] font-mono uppercase tracking-wider text-stone-400 leading-relaxed">
            Sin ciudad elegida se agrega el departamento completo; con ciudad,
            solo ese municipio. El ganador solo podrá elegir direcciones dentro
            de estas zonas (lo valida el backend).
          </p>
        </div>
      )}

      {error && <span className="text-xs text-red-600 block font-mono">{error}</span>}
    </fieldset>
  );
}
