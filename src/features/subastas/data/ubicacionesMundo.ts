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

const MAX_PAISES = 400;
const MAX_REGIONES = 2000;
const MAX_CIUDADES = 30000;
const NOMBRE_MAX = 200;
const CODIGO_MAX = 10;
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

function filtrarValidas<T>(crudos: unknown[], tope: number, parse: (e: unknown) => T | undefined): T[] {
  const salida: T[] = [];
  for (const crudo of crudos) {
    if (salida.length >= tope) break;
    const valido = parse(crudo);
    if (valido) salida.push(valido);
  }
  return salida;
}

const cachePaises = new Map<string, Promise<unknown>>();
const cacheRegiones = new Map<string, Promise<unknown>>();
const cacheCiudades = new Map<string, Promise<unknown>>();

async function pedir(ruta: string): Promise<unknown> {
  const res = await fetch(ruta, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`No se pudo cargar ${ruta} (HTTP ${res.status})`);
  return res.json();
}

function unaVez<T>(
  cache: Map<string, Promise<unknown>>,
  clave: string,
  cargar: () => Promise<T>,
): Promise<T> {
  const existente = cache.get(clave);
  if (existente) return existente as Promise<T>;
  const promesa = cargar().catch((e) => {
    cache.delete(clave);
    throw e;
  });
  cache.set(clave, promesa);
  return promesa;
}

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
        promesaRegionesGlobales = null;
        throw e;
      });
  }
  return promesaRegionesGlobales;
}

export function cargarPaises(): Promise<PaisMundo[]> {
  return unaVez(cachePaises, "paises", async () => {
    const crudo = await pedir(`${BASE_DATOS}/paises.json`);
    if (!Array.isArray(crudo)) throw new Error("paises.json con formato inesperado");
    return filtrarValidas(crudo, MAX_PAISES, parsePais);
  });
}

export function cargarRegiones(iso: string): Promise<RegionMundo[]> {
  if (!RE_ISO.test(iso)) return Promise.resolve([]);
  return unaVez(cacheRegiones, iso, async () => {
    const delPais = (await todasLasRegiones())[iso];
    if (!Array.isArray(delPais)) return [];
    return filtrarValidas(delPais, MAX_REGIONES, parseRegion);
  });
}

export function cargarCiudades(iso: string): Promise<CiudadMundo[]> {
  if (!RE_ISO.test(iso)) return Promise.resolve([]);
  return unaVez(cacheCiudades, iso, async () => {
    const crudo = await pedir(`${BASE_DATOS}/ciudades/${iso}.json`);
    if (!Array.isArray(crudo)) return [];
    return filtrarValidas(crudo, MAX_CIUDADES, parseCiudad);
  });
}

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
