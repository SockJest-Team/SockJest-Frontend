"use client";

/**
 * EtiquetaEnvio — resumen del alcance de envío de una subasta para las
 * tarjetas del catálogo y la página de detalle ("¿me sirve entrar o no?").
 *
 *  - Internacional    → 🌍 "Envío internacional"
 *  - NacionalTodo     → "Envío: {país} · todo el país"
 *  - NacionalRegiones → "Envío: {país} · {n} zona(s)" (title con los nombres)
 */

interface PropsEtiquetaEnvio {
  alcanceEnvio?: string;
  paisEnvio?: string | null;
  zonasEnvio?: { nombre: string }[];
  className?: string;
}

export function EtiquetaEnvio({
  alcanceEnvio,
  paisEnvio,
  zonasEnvio,
  className = "",
}: PropsEtiquetaEnvio) {
  if (alcanceEnvio === "Internacional") {
    return (
      <span
        className={`inline-flex items-center gap-1.5 text-[10px] font-mono
                    uppercase tracking-wider bg-blue-50 text-blue-800
                    border border-blue-200 px-2 py-1 ${className}`}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="w-3.5 h-3.5" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9S14.5 18.3 12 21M12 3c-2.5 2.7-3.8 5.7-3.8 9s1.3 6.3 3.8 9" />
        </svg>
        Envío internacional
      </span>
    );
  }

  const pais = paisEnvio ?? "—";
  const zonas = zonasEnvio ?? [];

  return (
    <span
      title={
        zonas.length > 0 ? `Zonas: ${zonas.map((z) => z.nombre).join(", ")}` : undefined
      }
      className={`inline-flex items-center gap-1.5 text-[10px] font-mono
                  uppercase tracking-wider bg-stone-100 text-stone-700
                  border border-stone-200 px-2 py-1 max-w-full ${className}`}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
        <path d="M12 21s-7-5.6-7-11a7 7 0 1 1 14 0c0 5.4-7 11-7 11z" />
        <circle cx="12" cy="10" r="2.5" />
      </svg>
      <span className="truncate">
        {alcanceEnvio === "NacionalRegiones"
          ? `Envío: ${pais} · ${zonas.length} zona${zonas.length === 1 ? "" : "s"}`
          : `Envío: ${pais} · todo el país`}
      </span>
    </span>
  );
}
