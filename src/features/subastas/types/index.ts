export type EstadoSubasta =
  | "Pendiente"
  | "Aprobada"
  | "Activa"
  | "Finalizada"
  | "Rechazada";

export interface ImagenSubasta {
  idImagen: string;
  url: string;
  esPrincipal: boolean;
  orden: number;
}

export interface Categoria {
  idCategoria: string;
  nombre: string;
}

export interface SubastaResumen {
  idSubasta: string;
  titulo: string;
  estado: EstadoSubasta;
  precioBase: string;
  motivoRechazo?: string | null;
  esPrivada: boolean;
  requiereReserva: boolean;
  fechaInicio: string;
  fechaFin: string;
  idCategoria2?: { idCategoria: string; nombre: string } | null;
  imagenes?: ImagenSubasta[];
  descripcion?: string | null;
  incrementoMinimoPct?: string;
  idSubastador?: { idUsuario: string; nombreCompleto: string } | null;
  alcanceEnvio?: TipoAlcanceEnvio;
  paisEnvio?: string | null;
  zonasEnvio?: { tipo: "Region" | "Ciudad"; codigo: string; nombre: string }[];
}

export interface SubastaDetalle {
  idSubasta: string;
  titulo: string;
  descripcion: string | null;
  politicaEnvio: string;
  precioBase: string;
  incrementoMinimoPct: string;
  requiereReserva: boolean;
  esPrivada: boolean;
  estado: EstadoSubasta;
  motivoRechazo: string | null;
  fechaInicio: string;
  fechaFin: string;
  categoria: { id: string; nombre: string } | null;
  imagenes: { idImagen: string; url: string; esPrincipal: boolean }[];
  subastador: { id: string | null; nombre: string; correo: string };
  esGanador?: boolean;
  alcanceEnvio: AlcanceEnvioSubasta;
}

export interface RespuestaDetalle {
  bloqueada: boolean;
  titulo?: string;
  subasta?: SubastaDetalle;
}

/**
 * Ubicación de envío tal como va en el PAYLOAD al backend.
 * El país es el mínimo obligatorio; el resto da exactitud al envío.
 */
export interface UbicacionEnvio {
  pais: string;
  region?: string;
  ciudad?: string;
  direccion?: string;
  latitud?: number;
  longitud?: number;
  radioCoberturaKm?: number;
}

/**
 * Estado de la ubicación dentro del formulario de creación:
 * todo opcional porque el usuario la llena a su ritmo
 * (el schema exige país si tocó cualquier campo).
 */
export interface UbicacionEnvioForm {
  pais?: string;
  region?: string;
  ciudad?: string;
  direccion?: string;
  latitud?: number;
  longitud?: number;
  radioCoberturaKm?: number;
}

// ---------------------------------------------------------------------------
// Alcance de envío (sustituye a la ubicación puntual en la creación)
// ---------------------------------------------------------------------------

export type TipoAlcanceEnvio =
  | "Internacional"
  | "NacionalTodo"
  | "NacionalRegiones";

/** Zona permitida: una región (departamento) o una ciudad concreta. */
export interface ZonaEnvio {
  tipo: "Region" | "Ciudad";
  /** Region: código (p.ej. "ANT") · Ciudad: "ANT:Medellín". */
  codigo: string;
  /** Etiqueta visible (p.ej. "Antioquia" / "Medellín (Antioquia)"). */
  nombre: string;
  lat?: number;
  lng?: number;
}

/** Alcance tal como va en el PAYLOAD al backend. */
export interface AlcanceEnvio {
  alcance: TipoAlcanceEnvio;
  pais?: string;
  zonas?: ZonaEnvio[];
}

/** Alcance dentro del formulario (todo lo llena el usuario a su ritmo). */
export interface AlcanceEnvioForm {
  alcance: TipoAlcanceEnvio;
  pais?: string;
  zonas: ZonaEnvio[];
}

/** Alcance de una subasta ya creada (viene del backend). */
export interface AlcanceEnvioSubasta {
  alcance: TipoAlcanceEnvio;
  pais: string | null;
  zonas: { tipo: "Region" | "Ciudad"; codigo: string; nombre: string; lat: number | null; lng: number | null }[];
}

/** Envío definido por el ganador de una subasta. */
export interface EnvioPedido {
  idEnvio: string;
  idSubasta: string;
  pais: string;
  regionCodigo: string;
  regionNombre: string;
  ciudad: string;
  direccion: string;
  estado: string;
  fechaDefinicion: string;
}

export interface PayloadCrearSubasta {
  titulo: string;
  descripcion?: string;
  politicaEnvio: string;
  precioBase: number;
  incrementoMinimoPct?: number;
  idCategoria: string;
  fechaInicio: string;
  fechaFin: string;
  limiteUsuariosConcurrentes?: number;
  esPrivada?: boolean;
  requiereReserva?: boolean;
  imagenes?: string[];
  alcanceEnvio?: AlcanceEnvio;
}

export interface ResultadoVerificacionImagen {
  url: string;
  origen: "link" | "upload";
}

export interface PujaEnVivo {
  idPuja: string;
  monto: string;
  pujador: string;
  precioActual: string;
  fechaFin?: string;
  extendida?: boolean;
  participantes: number;
  timestamp: number;
}

export const CONFIG_ESTADOS: Record<
  EstadoSubasta,
  { etiqueta: string; clasesBadge: string }
> = {
  Pendiente: {
    etiqueta: "En revisión",
    clasesBadge: "bg-amber-100 text-amber-700",
  },
  Aprobada: {
    etiqueta: "Aprobada · programada",
    clasesBadge: "bg-blue-100 text-blue-700",
  },
  Activa: { etiqueta: "● En vivo", clasesBadge: "bg-green-100 text-green-700" },
  Finalizada: {
    etiqueta: "Finalizada",
    clasesBadge: "bg-gray-100 text-gray-500",
  },
  Rechazada: { etiqueta: "Rechazada", clasesBadge: "bg-red-100 text-red-700" },
};

export interface AuctionCerrada {
  idSubasta: string;
  conGanador: boolean;
  montoFinal: string | null;
  timestamp: number;
}
