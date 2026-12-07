"use client";

/**
 * DefinirEnvioStep — paso 1 del checkout del ganador.
 *
 * Deja elegir país → departamento → ciudad y escribir la dirección de
 * entrega, PERO restringido al alcance de la subasta:
 *  - Internacional    → cualquier país.
 *  - NacionalTodo     → el país viene fijado por la subasta.
 *  - NacionalRegiones → solo los departamentos/municipios que el
 *    subastador agregó a la lista (departamento completo → cualquier
 *    municipio suyo; municipio concreto → solo ese).
 *
 * La restricción del formulario es UX: la validación REAL la hace el
 * backend (si manipulan la request, responde ENVIO_FUERA_DE_ALCANCE).
 */

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  subastaService,
  type PayloadDefinirEnvio,
} from "@/api/services/subastaService";
import { obtenerMensajeError } from "@/utils/helpers/error-messages";
import {
  cargarPaises,
  cargarRegiones,
  cargarCiudades,
  type PaisMundo,
  type RegionMundo,
  type CiudadMundo,
} from "@/features/subastas/data/ubicacionesMundo";
import type { AlcanceEnvioSubasta, EnvioPedido } from "@/features/subastas/types";

interface PropsDefinirEnvio {
  alcance: AlcanceEnvioSubasta;
  idSubasta: string;
  onDefinido: (envio: EnvioPedido) => void;
}

const CLASE_INPUT =
  "w-full bg-stone-50 border border-stone-200 px-4 py-3 text-stone-900 text-sm " +
  "focus:outline-none focus:border-stone-900 transition-colors rounded-none";

export function DefinirEnvioStep({
  alcance,
  idSubasta,
  onDefinido,
}: PropsDefinirEnvio) {
  const esInternacional = alcance.alcance === "Internacional";

  const [paises, setPaises] = useState<PaisMundo[]>([]);
  const [regiones, setRegiones] = useState<RegionMundo[]>([]);
  const [ciudades, setCiudades] = useState<CiudadMundo[]>([]);
  const [pais, setPais] = useState(esInternacional ? "" : (alcance.pais ?? ""));
  const [regionSel, setRegionSel] = useState("");
  const [ciudadSel, setCiudadSel] = useState("");
  const [direccion, setDireccion] = useState("");
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    cargarPaises()
      .then(setPaises)
      .catch(() => toast.error("No se pudo cargar la lista de países"));
  }, []);

  const paisActual = useMemo(
    () => paises.find((p) => p.nombre === pais),
    [paises, pais],
  );

  useEffect(() => {
    setRegionSel("");
    setCiudadSel("");
    if (!paisActual) {
      setRegiones([]);
      setCiudades([]);
      return;
    }
    cargarRegiones(paisActual.iso).then(setRegiones).catch(() => setRegiones([]));
    cargarCiudades(paisActual.iso).then(setCiudades).catch(() => setCiudades([]));
  }, [paisActual]);

  const zonasRegion = useMemo(
    () => new Set(alcance.zonas.filter((z) => z.tipo === "Region").map((z) => z.codigo)),
    [alcance],
  );
  const zonasCiudad = useMemo(
    () =>
      new Set(
        alcance.zonas.filter((z) => z.tipo === "Ciudad").map((z) => z.codigo),
      ),
    [alcance],
  );

  const regionesVisibles = useMemo(() => {
    if (alcance.alcance !== "NacionalRegiones") return regiones;
    // Solo regiones con cobertura: enteras o con algún municipio permitido.
    const conCiudades = new Set(
      alcance.zonas
        .filter((z) => z.tipo === "Ciudad")
        .map((z) => z.codigo.split(":")[0]),
    );
    return regiones.filter(
      (r) => zonasRegion.has(r.codigo) || conCiudades.has(r.codigo),
    );
  }, [regiones, alcance, zonasRegion]);

  const regionCompleta = zonasRegion.has(regionSel);

  const ciudadesVisibles = useMemo(() => {
    const deLaRegion = ciudades.filter((c) => c.codigoRegion === regionSel);
    if (alcance.alcance !== "NacionalRegiones" || regionCompleta) {
      return deLaRegion; // Región completa: cualquier municipio suyo.
    }
    return deLaRegion.filter((c) =>
      zonasCiudad.has(`${regionSel}:${c.nombre}`),
    );
  }, [ciudades, regionSel, alcance, regionCompleta, zonasCiudad]);

  async function guardar() {
    if (!pais) {
      toast.error("Selecciona el país de entrega.");
      return;
    }
    if (!regionSel) {
      toast.error("Selecciona el departamento de entrega.");
      return;
    }
    if (!ciudadSel) {
      toast.error("Selecciona la ciudad o municipio de entrega.");
      return;
    }
    if (direccion.trim().length < 10) {
      toast.error("Escribe la dirección completa (mínimo 10 caracteres).");
      return;
    }

    const region = regiones.find((r) => r.codigo === regionSel);
    if (!region) return;

    const payload: PayloadDefinirEnvio = {
      pais,
      regionCodigo: region.codigo,
      regionNombre: region.nombre,
      ciudad: ciudadSel,
      direccion: direccion.trim(),
    };

    setEnviando(true);
    try {
      const envio = await subastaService.definirEnvio(idSubasta, payload);
      toast.success("Dirección de envío guardada.");
      onDefinido(envio);
    } catch (e) {
      toast.error(obtenerMensajeError(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="bg-stone-50 border border-stone-200 p-4">
        <p className="text-[10px] font-mono uppercase tracking-widest text-stone-400">
          Alcance de esta subasta
        </p>
        <p className="text-sm text-stone-700 font-light leading-relaxed mt-1">
          {esInternacional
            ? "Envío internacional — puedes recibir en cualquier país."
            : alcance.alcance === "NacionalTodo"
              ? `Envío nacional — solo dentro de ${alcance.pais ?? "el país de la subasta"}.`
              : `Envío por zonas — solo ${alcance.zonas.map((z) => z.nombre).join(", ")} (${alcance.pais ?? ""}).`}
        </p>
      </div>

      <div>
        <label className="block text-[10px] font-mono uppercase tracking-widest text-stone-500 mb-1.5">
          País de entrega
        </label>
        {esInternacional ? (
          <select
            value={pais}
            onChange={(e) => setPais(e.target.value)}
            className={CLASE_INPUT + " cursor-pointer"}
          >
            <option value="">Selecciona un país…</option>
            {paises.map((p) => (
              <option key={p.iso} value={p.nombre}>
                {p.bandera} {p.nombre}
              </option>
            ))}
          </select>
        ) : (
          <input
            readOnly
            value={pais}
            className={CLASE_INPUT + " bg-stone-100 cursor-not-allowed"}
            title="Fijado por el alcance de la subasta"
          />
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-[10px] font-mono uppercase tracking-widest text-stone-500 mb-1.5">
            Departamento / región
          </label>
          <select
            value={regionSel}
            onChange={(e) => {
              setRegionSel(e.target.value);
              setCiudadSel("");
            }}
            disabled={!paisActual}
            className={CLASE_INPUT + " cursor-pointer disabled:opacity-50"}
          >
            <option value="">Selecciona…</option>
            {regionesVisibles.map((r) => (
              <option key={r.codigo} value={r.codigo}>
                {r.nombre}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-mono uppercase tracking-widest text-stone-500 mb-1.5">
            Ciudad / municipio
          </label>
          <select
            value={ciudadSel}
            onChange={(e) => setCiudadSel(e.target.value)}
            disabled={!regionSel}
            className={CLASE_INPUT + " cursor-pointer disabled:opacity-50"}
          >
            <option value="">Selecciona…</option>
            {ciudadesVisibles.map((c) => (
              <option key={c.nombre} value={c.nombre}>
                {c.nombre}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className="block text-[10px] font-mono uppercase tracking-widest text-stone-500 mb-1.5">
          Dirección de entrega
        </label>
        <textarea
          value={direccion}
          onChange={(e) => setDireccion(e.target.value)}
          maxLength={300}
          placeholder="Calle, número, barrio, apartamento, notas para el mensajero…"
          className={CLASE_INPUT + " h-20 resize-none"}
        />
      </div>

      <button
        type="button"
        onClick={() => void guardar()}
        disabled={enviando}
        className="w-full py-3.5 bg-stone-900 hover:bg-stone-800 disabled:opacity-60
                   text-white font-mono text-xs uppercase tracking-widest transition-colors"
      >
        {enviando ? "Guardando…" : "Confirmar dirección y continuar al pago"}
      </button>
    </div>
  );
}
