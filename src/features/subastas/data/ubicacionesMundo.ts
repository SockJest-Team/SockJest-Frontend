/**
 * Datos mundiales de ubicaciones para el LocationPicker de subastas.
 *
 * Fuente: volcado offline de `country-state-city` (GeoNames) convertido a
 * JSON compacto en `public/data/ubicaciones/`:
 *   - paises.json            (250 países: iso, nombre ES, bandera, centro, zoom)
 *   - regiones.json          (divisiones de primer nivel de todos los países)
 *   - ciudades/{ISO2}.json   (municipios/pueblos de cada país, con coordenadas)
 *
 * Los archivos se piden al mismo origen (CSP 'self'), son estáticos e
 * inmutables, y se cachean por módulo: cada país se descarga una sola vez
 * por sesión y regiones.json se comparte entre todos los países.
 *
 * HARDENING (por qué es difícil de explotar en silencio):
 *  - Nada se ejecuta: los archivos se leen con fetch + JSON.parse (no hay
 *    eval, ni scripts remotos, ni HTML inyectado — React solo pinta texto).
 *  - Todo dato se VALIDA en carga: forma de cada entrada, tipos, longitudes
 *    y rangos (lat −90..90, lng −180..180, zoom 2..12). Una entrada corrupta
 *    o inyectada se descarta en vez de renderizarse.
 *  - LÍMITES de tamaño: se acota el número de entradas aceptadas por
 *    archivo, de modo que un JSON manipulado (p.ej. 10⁶ de filas) no pueda
 *    congelar la página.
 *  - ISO sanitizado: las rutas se construyen solo con códigos de 2 letras
 *    mayúsculas (sin path traversal posible).
 *
 * Es un módulo puro (sin React): loaders + tipos.
 */

export interface PaisMundo {
  iso: string;
  nombre: string;
  bandera: string;
  lat: number;
  lng: number;
  zoom: number;
}

export interface RegionMundo {
  codigo: string;
  nombre: string;
  lat: number;
  lng: number;
  zoom: number;
}

export interface CiudadMundo {
  nombre: string;
  lat: number;
  lng: number;
  codigoRegion: string;
}

const BASE_DATOS = "/data/ubicaciones";

// --- Validación defensiva -----------------------------------------------
// Valores reales del dataset: 250 países, ≤ 57 regiones/país (US), ≤ 19.821
// ciudades/país (US). Los topes quedan holgados pero acotan cualquier
// payload manipulado.
const MAX_PAISES = 400;
const MAX_REGIONES = 2000;
const MAX_CIUDADES = 30000;
const NOMBRE_MAX = 200; // caracteres
const CODIGO_MAX = 10; // códigos de región GeoNames (p.ej. "ANT")
const RE_ISO = /^[A-Z]{2}$/;

function esNumero(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function esCoordenada(v: unknown, min: number, max: number): v is number {
  return esNumero(v) && v >= min && v <= max;
}

function esZoom(v: unknown): v is number {
  return esNumero(v) && v >= 2 && v <= 12;
}

function esTexto(v: unknown, max: number): v is string {
  return typeof v === "string" && v.length > 0 && v.length <= max;
}

function parsePais(entrada: unknown): PaisMundo | undefined {
  if (!Array.isArray(entrada) || entrada.length < 6) return undefined;
  const [iso, nombre, bandera, lat, lng, zoom] = entrada;
  if (typeof iso !== "string" || !RE_ISO.test(iso)) return undefined;
  if (!esTexto(nombre, NOMBRE_MAX)) return undefined;
  if (!esCoordenada(lat, -90, 90) || !esCoordenada(lng, -180, 180)) return undefined;
  if (!esZoom(zoom)) return undefined;
  return {
    iso,
    nombre,
    bandera: typeof bandera === "string" ? bandera.slice(0, 8) : "",
    lat,
    lng,
    zoom,
  };
}

function parseRegion(entrada: unknown): RegionMundo | undefined {
  if (!Array.isArray(entrada) || entrada.length < 5) return undefined;
  const [codigo, nombre, lat, lng, zoom] = entrada;
  if (!esTexto(codigo, CODIGO_MAX) || !esTexto(nombre, NOMBRE_MAX)) return undefined;
  if (!esCoordenada(lat, -90, 90) || !esCoordenada(lng, -180, 180)) return undefined;
  if (!esZoom(zoom)) return undefined;
  return { codigo, nombre, lat, lng, zoom };
}

function parseCiudad(entrada: unknown): CiudadMundo | undefined {
  if (!Array.isArray(entrada) || entrada.length < 4) return undefined;
  const [nombre, lat, lng, codigoRegion] = entrada;
  if (!esTexto(nombre, NOMBRE_MAX)) return undefined;
  if (!esCoordenada(lat, -90, 90) || !esCoordenada(lng, -180, 180)) return undefined;
  return {
    nombre,
    lat,
    lng,
    codigoRegion: typeof codigoRegion === "string" ? codigoRegion.slice(0, CODIGO_MAX) : "",
  };
}

/** Aplica el parser a cada entrada descartando las inválidas y acota el total. */
function filtrarValidas<T>(crudos: unknown[], tope: number, parse: (e: unknown) => T | undefined): T[] {
  const salida: T[] = [];
  for (const crudo of crudos) {
    if (salida.length >= tope) break;
    const valido = parse(crudo);
    if (valido) salida.push(valido);
  }
  return salida;
}

// --- Loaders con caché de módulo -----------------------------------------
// Datos estáticos e inmutables: una promesa por archivo evita repeticiones
// (regiones.json se descarga UNA vez aunque cambies de país varias veces).

const cachePaises = new Map<string, Promise<unknown>>();
const cacheRegiones = new Map<string, Promise<unknown>>();
const cacheCiudades = new Map<string, Promise<unknown>>();

async function pedir(ruta: string): Promise<unknown> {
  const res = await fetch(ruta, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`No se pudo cargar ${ruta} (HTTP ${res.status})`);
  return res.json(); // JSON.parse lanza si no es JSON: nunca se evalúa nada
}

function unaVez<T>(
  cache: Map<string, Promise<unknown>>,
  clave: string,
  cargar: () => Promise<T>,
): Promise<T> {
  const existente = cache.get(clave);
  if (existente) return existente as Promise<T>;
  const promesa = cargar().catch((e) => {
    cache.delete(clave); // reintento posible en el próximo uso
    throw e;
  });
  cache.set(clave, promesa);
  return promesa;
}

/** regiones.json compartido: una única descarga para todos los países. */
let promesaRegionesGlobales: Promise<Record<string, unknown>> | null = null;

function todasLasRegiones(): Promise<Record<string, unknown>> {
  if (!promesaRegionesGlobales) {
    promesaRegionesGlobales = pedir(`${BASE_DATOS}/regiones.json`)
      .then((crudo) => {
        if (!crudo || typeof crudo !== "object" || Array.isArray(crudo)) {
          throw new Error("regiones.json con formato inesperado");
        }
        return crudo as Record<string, unknown>;
      })
      .catch((e) => {
        promesaRegionesGlobales = null; // permite reintentar luego
        throw e;
      });
  }
  return promesaRegionesGlobales;
}

/** Los 250 países del mundo (12 KB, se pide al montar el picker). */
export function cargarPaises(): Promise<PaisMundo[]> {
  return unaVez(cachePaises, "paises", async () => {
    const crudo = await pedir(`${BASE_DATOS}/paises.json`);
    if (!Array.isArray(crudo)) throw new Error("paises.json con formato inesperado");
    return filtrarValidas(crudo, MAX_PAISES, parsePais);
  });
}

/** Regiones (departamentos/estados/provincias) de un país. */
export function cargarRegiones(iso: string): Promise<RegionMundo[]> {
  if (!RE_ISO.test(iso)) return Promise.resolve([]); // ISO sanitizado
  return unaVez(cacheRegiones, iso, async () => {
    const delPais = (await todasLasRegiones())[iso];
    if (!Array.isArray(delPais)) return [];
    return filtrarValidas(delPais, MAX_REGIONES, parseRegion);
  });
}

/** Municipios y pueblos de un país (se descargan solo al elegir el país). */
export function cargarCiudades(iso: string): Promise<CiudadMundo[]> {
  if (!RE_ISO.test(iso)) return Promise.resolve([]); // ISO sanitizado
  return unaVez(cacheCiudades, iso, async () => {
    const crudo = await pedir(`${BASE_DATOS}/ciudades/${iso}.json`);
    if (!Array.isArray(crudo)) return [];
    return filtrarValidas(crudo, MAX_CIUDADES, parseCiudad);
  });
}

/** Busca un país por su nombre (español) sin importar mayúsculas/tildes. */
export function normalizarTexto(t: string): string {
  return t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

export function buscarPaisPorNombre(
  paises: PaisMundo[],
  nombre?: string | null,
): PaisMundo | undefined {
  if (!nombre) return undefined;
  const objetivo = normalizarTexto(nombre);
  return paises.find(
    (p) =>
      normalizarTexto(p.nombre) === objetivo ||
      p.iso.toLowerCase() === objetivo ||
      normalizarTexto(p.nombre).startsWith(objetivo),
  );
}
