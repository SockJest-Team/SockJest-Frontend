"use client";

/**
 * LocationPicker — selector de ubicación de envío para la creación de subastas.
 *
 * Tres formas de fijar la ubicación, todas sincronizadas:
 *  1. Mapa: click o arrastre del pin → coordenadas exactas + geocodificación
 *     inversa (Nominatim/OSM) que completa país, región, ciudad y dirección.
 *  2. Listas mundiales: país (250, con banderas) → región/departamento →
 *     ciudad/municipio. Cada selección vuela el mapa a esa ubicación.
 *  3. GPS: botón "Usar mi ubicación" (pide permiso al navegador; funciona
 *     en localhost y en producción HTTPS).
 *
 * Datos: JSON estático offline generado desde `country-state-city`
 * (GeoNames) en public/data/ubicaciones — países y regiones del mundo
 * completo y ~148.000 municipios, cargados lazy por país.
 *
 * Es un componente controlado: `value`/`onChange` lo conecta react-hook-form
 * vía <Controller>. No conoce TanStack Query ni Zustand (regla de features).
 *
 * Nominatim (política de uso de OSM): máximo 1 petición/segundo y User-Agent
 * o Referer identificable — el navegador envía Referer solo. Aquí se hace
 * throttle de 1.1s entre consultas y solo al fijar un punto (nunca en cada
 * movimiento del ratón).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Crosshair, Loader2, MapPin } from "lucide-react";
import { Campo } from "@/components/ui/Campo";
import {
  buscarPaisPorNombre,
  cargarCiudades,
  cargarPaises,
  cargarRegiones,
  normalizarTexto,
  type CiudadMundo,
  type PaisMundo,
  type RegionMundo,
} from "../data/ubicacionesMundo";
import type { UbicacionEnvioForm } from "../types";

const MapaLeaflet = dynamic(() => import("./MapaLeaflet"), {
  ssr: false,
  loading: () => (
    <div className="flex h-72 w-full items-center justify-center bg-stone-100 sm:h-80">
      <span className="font-mono text-[10px] uppercase tracking-widest text-stone-400">
        Cargando mapa…
      </span>
    </div>
  ),
});

const CLASES_INPUT =
  "w-full bg-stone-50 border border-stone-200 px-4 py-3 text-stone-900 text-sm " +
  "focus:outline-none focus:border-stone-900 transition-colors rounded-none";
const CLASES_SELECT =
  "w-full bg-stone-50 border border-stone-200 px-3 py-3 text-stone-900 text-sm " +
  "focus:outline-none focus:border-stone-900 transition-colors rounded-none appearance-none cursor-pointer";
const INTERVALO_MINIMO_MS = 1100; // política Nominatim: < 1 req/s
const ZOOM_CIUDAD = 12;
const MAX_OPCIONES_CIUDAD = 500;

interface PropsLocationPicker {
  value?: UbicacionEnvioForm;
  onChange: (ubicacion: UbicacionEnvioForm | undefined) => void;
  error?: string;
}

interface RespuestaNominatim {
  address?: {
    country?: string;
    country_code?: string;
    state?: string;
    city?: string;
    town?: string;
    village?: string;
    municipality?: string;
    road?: string;
    house_number?: string;
  };
}

interface Vuelo {
  centro: [number, number];
  zoom: number;
  k: number;
}

type EstadoGeo = "inactivo" | "pidiendo" | "denegado" | "no-disponible" | "error";

function nombresMatchen(a?: string | null, b?: string | null): boolean {
  if (!a || !b) return false;
  const na = normalizarTexto(a);
  const nb = normalizarTexto(b);
  return na === nb || na.includes(nb) || nb.includes(na);
}

export function LocationPicker({ value, onChange, error }: PropsLocationPicker) {
  const [paises, setPaises] = useState<PaisMundo[]>([]);
  const [regiones, setRegiones] = useState<RegionMundo[]>([]);
  const [ciudades, setCiudades] = useState<CiudadMundo[]>([]);
  const [cargandoCiudades, setCargandoCiudades] = useState(false);
  const [paisIso, setPaisIso] = useState("");
  const [geocodificando, setGeocodificando] = useState(false);
  const [errorGeo, setErrorGeo] = useState<string | null>(null);
  const [estadoGeo, setEstadoGeo] = useState<EstadoGeo>("inactivo");
  const [vuelo, setVuelo] = useState<Vuelo | undefined>(undefined);

  const ultimaPeticionRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  // --- Datos del mundo: países al montar ---
  useEffect(() => {
    let vivo = true;
    cargarPaises()
      .then((lista) => vivo && setPaises(lista))
      .catch(() => vivo && setErrorGeo("No se pudo cargar la lista de países."));
    return () => {
      vivo = false;
    };
  }, []);

  // --- Sincroniza los dropdowns con value.pais (p.ej. tras un click en el
  //     mapa que geocodificó un país) y carga sus regiones y ciudades ---
  useEffect(() => {
    if (!paises.length) return;
    const pais = buscarPaisPorNombre(paises, value?.pais);
    const iso = pais?.iso ?? "";
    if (iso === paisIso) return;
    setPaisIso(iso);
    setRegiones([]);
    setCiudades([]);
    if (!iso) return;

    let vivo = true;
    cargarRegiones(iso)
      .then((lista) => vivo && setRegiones(lista))
      .catch(() => undefined);
    setCargandoCiudades(true);
    cargarCiudades(iso)
      .then((lista) => vivo && setCiudades(lista))
      .catch(() => undefined)
      .finally(() => vivo && setCargandoCiudades(false));
    return () => {
      vivo = false;
    };
  }, [paises, value?.pais, paisIso]);

  const actualizar = useCallback(
    (parcial: Partial<UbicacionEnvioForm>) => {
      onChange({ ...value, ...parcial });
    },
    [onChange, value],
  );

  const volarA = useCallback((centro: [number, number], zoom: number) => {
    setVuelo((v) => ({ centro, zoom, k: (v?.k ?? 0) + 1 }));
  }, []);

  /** Geocodificación inversa con throttle + cancelación de la petición previa. */
  const geocodificar = useCallback(
    async (lat: number, lng: number) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const espera = INTERVALO_MINIMO_MS - (Date.now() - ultimaPeticionRef.current);
      if (espera > 0) await new Promise((r) => setTimeout(r, espera));
      if (controller.signal.aborted) return;
      ultimaPeticionRef.current = Date.now();

      setGeocodificando(true);
      setErrorGeo(null);
      try {
        const url =
          "https://nominatim.openstreetmap.org/reverse?format=jsonv2" +
          `&lat=${lat}&lon=${lng}&zoom=18&accept-language=es`;
        const res = await fetch(url, {
          signal: controller.signal,
          headers: { Accept: "application/json" },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        const datos: RespuestaNominatim = await res.json();
        const a = datos.address;
        if (!a) throw new Error("Sin dirección");

        const ciudad = a.city ?? a.town ?? a.village ?? a.municipality ?? "";
        const direccion = [a.road, a.house_number].filter(Boolean).join(" # ");

        actualizar({
          pais: a.country ?? value?.pais,
          region: a.state ?? "",
          ciudad,
          direccion: direccion || "",
        });
      } catch (e) {
        if ((e as Error).name !== "AbortError") {
          setErrorGeo(
            "No pudimos identificar la dirección exacta. Escríbela tú o ajusta el pin.",
          );
        }
      } finally {
        setGeocodificando(false);
      }
    },
    [actualizar, value?.pais],
  );

  const fijarPunto = useCallback(
    (p: { lat: number; lng: number }, opciones?: { volar?: boolean; zoom?: number }) => {
      actualizar({
        latitud: Number(p.lat.toFixed(6)),
        longitud: Number(p.lng.toFixed(6)),
      });
      if (opciones?.volar) volarA([p.lat, p.lng], opciones.zoom ?? ZOOM_CIUDAD);
      void geocodificar(p.lat, p.lng);
    },
    [actualizar, geocodificar, volarA],
  );

  // --- Selecciones de los dropdowns: cada una vuela el mapa ---
  const cambiarPais = useCallback(
    (nombrePais: string) => {
      if (!nombrePais) {
        setPaisIso("");
        setRegiones([]);
        setCiudades([]);
        actualizar({ pais: "", region: "", ciudad: "", direccion: "" });
        return;
      }
      const pais = paises.find(
        (p) => p.nombre === nombrePais || p.iso === nombrePais,
      );
      actualizar({
        pais: pais?.nombre ?? nombrePais,
        region: "",
        ciudad: "",
        direccion: "",
      });
      if (pais) volarA([pais.lat, pais.lng], pais.zoom);
    },
    [actualizar, paises, volarA],
  );

  const regionActual = useMemo(
    () => regiones.find((r) => nombresMatchen(r.nombre, value?.region)),
    [regiones, value?.region],
  );

  const cambiarRegion = useCallback(
    (nombreRegion: string) => {
      actualizar({
        region: nombreRegion || "",
        ciudad: "",
      });
      const r = regiones.find((x) => x.nombre === nombreRegion);
      if (r) volarA([r.lat, r.lng], r.zoom);
    },
    [actualizar, regiones, volarA],
  );

  /** Ciudades sugeridas: de la región elegida (o de todo el país), limitadas. */
  const ciudadesSugeridas = useMemo(() => {
    const base = regionActual
      ? ciudades.filter((c) => c.codigoRegion === regionActual.codigo)
      : ciudades;
    return [...base]
      .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"))
      .slice(0, MAX_OPCIONES_CIUDAD);
  }, [ciudades, regionActual]);

  const cambiarCiudad = useCallback(
    (nombreCiudad: string) => {
      actualizar({ ciudad: nombreCiudad });
      const c = ciudades.find(
        (x) => normalizarTexto(x.nombre) === normalizarTexto(nombreCiudad),
      );
      if (c) fijarPunto({ lat: c.lat, lng: c.lng }, { volar: true });
    },
    [actualizar, ciudades, fijarPunto],
  );

  // --- GPS: pedir la ubicación actual del usuario ---
  const usarMiUbicacion = useCallback(() => {
    if (!navigator.geolocation) {
      setEstadoGeo("no-disponible");
      return;
    }
    setEstadoGeo("pidiendo");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setEstadoGeo("inactivo");
        fijarPunto(
          { lat: pos.coords.latitude, lng: pos.coords.longitude },
          { volar: true, zoom: 16 },
        );
      },
      (err) => {
        setEstadoGeo(
          err.code === err.PERMISSION_DENIED ? "denegado" : "error",
        );
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 },
    );
  }, [fijarPunto]);

  const radioKm = useMemo(() => {
    const n = Number(value?.radioCoberturaKm);
    return Number.isFinite(n) && n > 0 ? n : undefined;
  }, [value?.radioCoberturaKm]);

  const resumen = useMemo(
    () => [value?.ciudad, value?.region, value?.pais].filter(Boolean).join(", "),
    [value?.ciudad, value?.region, value?.pais],
  );

  const hayPunto =
    value?.latitud !== undefined && value?.longitud !== undefined;

  const textoBotonGeo =
    estadoGeo === "pidiendo"
      ? "Detectando…"
      : estadoGeo === "denegado"
        ? "Permiso denegado — reintentar"
        : "Usar mi ubicación";

  return (
    <div className="space-y-4 rounded-lg border border-stone-200 bg-white p-5">
      {/* Encabezado */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-widest text-stone-500">
            Ubicación de envío
          </p>
          <p className="text-xs text-stone-400">
            Clic en el mapa, elige país / región / municipio o usa tu ubicación actual
          </p>
        </div>
        <button
          type="button"
          onClick={usarMiUbicacion}
          disabled={estadoGeo === "pidiendo"}
          className="inline-flex items-center gap-2 bg-stone-900 px-4 py-2 font-mono
                     text-[10px] uppercase tracking-widest text-white transition-colors
                     hover:bg-stone-700 disabled:opacity-60"
        >
          {estadoGeo === "pidiendo" ? (
            <Loader2 size={13} className="animate-spin" aria-hidden />
          ) : (
            <Crosshair size={13} aria-hidden />
          )}
          {textoBotonGeo}
        </button>
      </div>

      {/* Mapa */}
      <div className="relative overflow-hidden rounded-lg border border-stone-200">
        <MapaLeaflet
          punto={hayPunto ? { lat: value!.latitud!, lng: value!.longitud! } : undefined}
          radioMetros={radioKm ? radioKm * 1000 : undefined}
          vueloA={vuelo}
          onPuntoCambio={(p) => fijarPunto(p)}
        />
        {hayPunto && (
          <div className="pointer-events-none absolute bottom-2 left-2 z-[1100] rounded-md
                          bg-white/90 px-2 py-1 font-mono text-[10px] text-stone-600 shadow-sm">
            {value!.latitud!.toFixed(5)}, {value!.longitud!.toFixed(5)}
          </div>
        )}
        {/* La atribución de los tiles la pinta el control oficial de Leaflet
            dentro del propio mapa (© OpenStreetMap / Esri). */}
      </div>

      {/* Estados: GPS y geocodificación */}
      {estadoGeo === "denegado" && (
        <p className="border-l-2 border-red-400 bg-red-50 px-3 py-2 text-xs text-red-700">
          El navegador bloqueó la ubicación. Habilítala en el candado de la barra de
          direcciones (Sitio → Permisos → Ubicación) y vuelve a intentarlo.
        </p>
      )}
      {estadoGeo === "no-disponible" && (
        <p className="border-l-2 border-red-400 bg-red-50 px-3 py-2 text-xs text-red-700">
          Tu navegador no soporta geolocalización. Usa el mapa o escribe la ubicación.
        </p>
      )}
      {estadoGeo === "error" && (
        <p className="border-l-2 border-amber-400 bg-amber-50 px-3 py-2 text-xs text-amber-700">
          No se pudo determinar tu ubicación (señal insuficiente). Usa el mapa.
        </p>
      )}
      {geocodificando && (
        <p className="inline-flex items-center gap-2 font-mono text-xs text-stone-500">
          <Loader2 size={13} className="animate-spin" aria-hidden />
          Identificando la dirección exacta…
        </p>
      )}
      {!geocodificando && errorGeo && (
        <p className="text-xs text-amber-700 font-mono">{errorGeo}</p>
      )}
      {error && <p className="text-xs text-red-600 font-mono">{error}</p>}

      {resumen && (
        <p className="inline-flex items-center gap-2 border-l-2 border-stone-900 bg-stone-50 px-4 py-2 text-sm text-stone-700">
          <MapPin size={14} className="shrink-0 text-stone-500" aria-hidden />
          {resumen}
        </p>
      )}

      {/* Selección: país → región → municipio */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Campo label="País">
          <select
            value={
              paises.some((p) => p.nombre === value?.pais)
                ? value?.pais ?? ""
                : ""
            }
            onChange={(e) => cambiarPais(e.target.value)}
            className={CLASES_SELECT}
          >
            <option value="">Selecciona…</option>
            {paises.map((p) => (
              <option key={p.iso} value={p.nombre}>
                {p.bandera} {p.nombre}
              </option>
            ))}
            {value?.pais && !paises.some((p) => p.nombre === value.pais) && (
              <option value={value.pais}>{value.pais}</option>
            )}
          </select>
        </Campo>

        {regiones.length > 0 ? (
          <Campo label="Región / Departamento">
            <select
              value={regionActual?.nombre ?? (value?.region ?? "")}
              onChange={(e) => cambiarRegion(e.target.value)}
              className={CLASES_SELECT}
            >
              <option value="">Selecciona…</option>
              {regiones.map((r) => (
                <option key={r.codigo} value={r.nombre}>
                  {r.nombre}
                </option>
              ))}
              {value?.region && !regionActual && (
                <option value={value.region}>{value.region}</option>
              )}
            </select>
          </Campo>
        ) : (
          <Campo label="Región / Departamento">
            <input
              type="text"
              value={value?.region ?? ""}
              onChange={(e) => actualizar({ region: e.target.value })}
              className={CLASES_INPUT}
              placeholder={
                paisIso ? "Sin regiones registradas" : "Ej: Antioquia"
              }
              maxLength={150}
            />
          </Campo>
        )}

        <Campo
          label="Ciudad / Municipio"
          hint={cargandoCiudades ? "Cargando municipios…" : undefined}
        >
          <input
            list="opciones-ciudad-livebid"
            value={value?.ciudad ?? ""}
            onChange={(e) => cambiarCiudad(e.target.value)}
            className={CLASES_INPUT}
            placeholder="Escribe para buscar…"
            maxLength={150}
          />
          <datalist id="opciones-ciudad-livebid">
            {ciudadesSugeridas.map((c) => (
              <option key={c.nombre} value={c.nombre} />
            ))}
          </datalist>
        </Campo>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Campo
          label="Dirección (opcional)"
          hint="Calle y número: la mayor exactitud para el envío"
        >
          <input
            type="text"
            value={value?.direccion ?? ""}
            onChange={(e) => actualizar({ direccion: e.target.value })}
            className={CLASES_INPUT}
            placeholder="Ej: Cra 43A # 18 Sur-90"
            maxLength={300}
          />
        </Campo>
        <Campo
          label="Cobertura de envío (km)"
          hint="Radio al que envías. Se dibuja en el mapa"
        >
          <input
            type="number"
            min={0.5}
            max={2000}
            step={0.5}
            value={value?.radioCoberturaKm ?? ""}
            onChange={(e) => {
              const v = e.target.value;
              actualizar({
                radioCoberturaKm: v === "" ? undefined : Number(v),
              });
            }}
            className={CLASES_INPUT}
            placeholder="Ej: 25"
          />
        </Campo>
      </div>

      {/* Coordenadas: editables y consultables de nuevo */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Campo label="Latitud">
          <input
            type="number"
            step="any"
            min={-90}
            max={90}
            value={value?.latitud ?? ""}
            onChange={(e) => {
              const v = e.target.value;
              actualizar({ latitud: v === "" ? undefined : Number(v) });
            }}
            className={CLASES_INPUT}
            placeholder="6.244203"
          />
        </Campo>
        <Campo label="Longitud">
          <input
            type="number"
            step="any"
            min={-180}
            max={180}
            value={value?.longitud ?? ""}
            onChange={(e) => {
              const v = e.target.value;
              actualizar({ longitud: v === "" ? undefined : Number(v) });
            }}
            className={CLASES_INPUT}
            placeholder="-75.581215"
          />
        </Campo>
      </div>

      {hayPunto && (
        <button
          type="button"
          onClick={() => void geocodificar(value!.latitud!, value!.longitud!)}
          className="font-mono text-[10px] uppercase tracking-widest text-stone-500
                     underline underline-offset-4 transition-colors hover:text-stone-900"
        >
          Volver a buscar la dirección de estas coordenadas
        </button>
      )}
    </div>
  );
}
