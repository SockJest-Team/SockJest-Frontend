# Ubicación de envío en la creación de subastas (LocationPicker)

> Feature: el formulario **"Publicar Nuevo Lote"** (`/mis-subastas/nueva`) incluye
> un selector de ubicación de envío con mapa interactivo, selección por
> país/región/municipio de **todo el mundo** y punto exacto por coordenadas.
> Objetivo: que el envío del lote ganado sea lo más exacto posible.

## Decisión de librería

| Criterio | ✅ react-leaflet v5 + Leaflet 1.9 | react-simple-maps | MapLibre GL | Mapbox / Google Maps |
|---|---|---|---|---|
| React 19 | **Es su requisito** (v5.0.0 exige React 19 como peer dependency) | ❌ No soportado (issue [#388](https://github.com/zcreativelabs/react-simple-maps/issues/388)) | ✓ vía wrapper comunitario | ✓ |
| Costo / API key | **Gratis, sin API key** (tiles OpenStreetMap + Esri) | Gratis | Gratis (requiere proveedor) | Pago + API key |
| Coordenadas exactas | ✓ click → lat/lng, pin arrastrable, círculo de radio | ❌ solo selección país/región SVG | ✓ | ✓ |
| Selección país/región | ✓ **dataset mundial offline** + geocodificación inversa | ✓ (su punto fuerte) | Manual | Nativo |
| Estado en este repo | **Ya instalada** (`leaflet@^1.9.4`, `react-leaflet@^5.0.0`) | No instalada | No instalada | No instalada |

**Decisión**: `react-leaflet v5` + tiles **OpenStreetMap** (vista mapa) y
**Esri World Imagery** (vista satélite), ambos **sin API key** + geocodificación
inversa con **Nominatim** + dataset mundial offline generado desde
**`country-state-city`** (volcado GeoNames).
Cero dependencias nuevas en `package.json`, cero API keys.

> Nota sobre CARTO: los basemaps de CARTO (`basemaps.cartocdn.com`) exigían
> API key y por eso se reemplazaron. Una API key en el frontend es un
> **secreto público**: viaja en cada descarga del bundle, cualquiera puede
> extraerla de DevTools y consumir tu cuota o tu tarjeta en silencio. Con
> OSM + Esri keyless no hay nada que filtrar, robar ni abusar. Si algún día
> se quiere CARTO/Mapbox, ver el apéndice "Cómo obtener una API key".

## Cómo funciona el selector

Tres formas de fijar la ubicación, todas sincronizadas entre sí:

1. **Por mapa (exacto)**: clic en cualquier punto o arrastre del pin → guarda
   `latitud`/`longitud` (6 decimales, ~0.1 m) y consulta en Nominatim la
   dirección completa (país, región, ciudad, dirección). Los dropdowns se
   actualizan solos con el país detectado.
2. **Por listas mundiales**: dropdown de **país** (250 países con banderas, en
   español) → **región/departamento/estado** (~5.000 divisiones de primer
   nivel) → **ciudad/municipio** (buscador con autocompletado, ~148.000
   municipios). **Cada selección vuela el mapa** (`flyTo`) a esa ubicación con
   el zoom adecuado, y al elegir una ciudad se fija el pin en sus coordenadas.
3. **GPS**: botón **"Usar mi ubicación"** — pide el permiso de ubicación al
   navegador (funciona en `localhost` y en producción HTTPS), vuela al punto
   detectado y completa la dirección.

Extras:
- **Radio de cobertura (km)**: se dibuja un círculo punteado en el mapa —
  "envío solo dentro de este radio".
- Coordenadas editables a mano (lat/lng validadas, van juntas).
- Si Nominatim falla o no hay internet, el punto queda guardado igual y los
  campos se rellenan a mano.

### Datos mundiales (offline)

Generados una vez con Node desde `country-state-city` y servidos como JSON
estático desde `public/data/ubicaciones/` (mismo origen, cacheable):

| Archivo | Contenido | Tamaño |
|---|---|---|
| `paises.json` | 250 países: iso, nombre ES (`Intl.DisplayNames`), bandera, centro, zoom | 12 KB |
| `regiones.json` | Divisiones de primer nivel de todos los países, con centro y zoom | 224 KB |
| `ciudades/{ISO2}.json` | Municipios/pueblos de cada país con lat/lng (250 archivos, se descargan lazy al elegir el país) | ~5.3 MB total |

Los nombres de países están en español; los de regiones y ciudades son los
nombres locales (GeoNames).

### Política de uso de Nominatim (importante)

Nominatim público tiene límite de **1 petición/segundo** y exige
identificarse. El componente respeta la política: throttle de 1.1 s,
solo consulta al fijar un punto (nunca en cada movimiento del ratón) y
cancela la petición anterior con `AbortController`.

## Inicialización segura del mapa y los países

Cómo se inicializan el mapa y los datos para minimizar la superficie de
ataque (por vector, con la mitigación concreta que ya está en el código):

| Vector | Mitigación implementada |
|---|---|
| **Robo/abuso de API key** (el ataque "silencioso" típico de apps de mapas: te extraen la key y consumen tu cuota/costos) | **No hay ninguna key en el frontend**. Tiles OSM y Esri keyless; el dataset de ciudades es propio (mismo origen). Nada que filtrar ni facturar. |
| **XSS** (datos maliciosos que ejecutan script al pintarse) | React escapa todo por defecto; no hay `dangerouslySetInnerHTML`; el único HTML crudo es el SVG del pin, que es una **constante** (no interpolación); las respuestas de Nominatim y los nombres del dataset solo se pintan como texto. |
| **Inyección en URLs** (SSRF/query-string) | La URL de Nominatim se construye solo con `lat`/`lng` ya validados numéricamente; las rutas de datos solo aceptan ISO de 2 letras mayúsculas (`/^[A-Z]{2}$/`, sin path traversal); el buscador de municipios filtra contra el dataset local (no viaja al servidor). |
| **Datos manipulados** (alguien reemplaza un JSON o un proxy lo altera) | Todo dato se **valida en carga**: forma de cada entrada, tipos, longitudes máximas y rangos (lat −90..90, lng −180..180, zoom 2..12). Las entradas inválidas se descartan; un archivo corrupto no renderiza nada raro. |
| **DoS de la interfaz** (payload gigante que congela la página) | Topes duros por archivo: ≤ 400 países, ≤ 2.000 regiones, ≤ 30.000 ciudades, nombres ≤ 200 caracteres. Un JSON hinchado se trunca, no bloquea el hilo. |
| **Ejecución de código en la carga** (supply chain del dato) | Los JSON se leen con `fetch` + `JSON.parse` (parsear nunca evalúa); no se cargan scripts de terceros para inicializar nada; CSP `script-src 'self' 'unsafe-inline'` (sin `eval`, sin remotos). |
| **Abuso de servicios gratuitos** (que baneen tu IP dominio) | Nominatim con throttle 1.1 s + `AbortController`; atribución visible de OSM/Esri (requisito de sus políticas de uso). |
| **Estado inicial pesado** (render bloqueado) | Carga 100 % lazy y posterior a la interacción: al abrir la página solo 12 KB (países); `regiones.json` una única vez (224 KB, compartida entre países); ciudades solo del país elegido, cacheadas en módulo (volver a un país ya visto = 0 red). |

Resumen: el mapa y las listas se inicializan **sin ejecutar nada**, **sin
secretos** y **sin confianza ciega en los datos**: primero se descargan
como texto del mismo origen, luego se validan, y solo entonces se pintan.

## Correcciones de seguridad (CSP y permisos)

### WebSockets de socket.io bloqueados por CSP

**Síntoma**: `Connecting to 'ws://localhost:4000/socket.io/…' violates
"connect-src …"` — la sala en vivo no conectaba.

**Causa**: `next.config.ts` declaraba `http://localhost:4000` en
`connect-src`, pero CSP trata los esquemas `http:` y `ws:` por separado.

**Fix**: se añadieron explícitamente `ws://localhost:3000`,
`ws://localhost:4000`, `ws://192.168.0.120:3000` y `ws://192.168.0.120:4000`
(en producción los backend ya tenían `wss://`, que sí estaba).

### Geolocalización bloqueada por Permissions-Policy

**Síntoma**: `Permissions policy violation: Geolocation access has been
blocked because of a permissions policy applied to the current document`.

**Causa**: el header decía `geolocation=()` (denegado en todas partes).

**Fix**: `geolocation=(self)` — permite pedir la ubicación en el propio
sitio, en local y en producción (los navegadores exigen HTTPS fuera de
localhost, que producción ya cumple).

Además, `connect-src` ahora incluye `https://nominatim.openstreetmap.org`
(geocodificación del picker) y los tiles del mapa quedan cubiertos por el
`img-src https:` existente (OpenStreetMap y Esri van por HTTPS).

## Estructura de datos

Payload opcional `ubicacion` en `POST /subastas`:

```json
{
  "ubicacion": {
    "pais": "Colombia",
    "region": "Antioquia",
    "ciudad": "Medellín",
    "direccion": "Cra 43A # 18 Sur-90",
    "latitud": 6.209234,
    "longitud": -75.572845,
    "radioCoberturaKm": 25
  }
}
```

Reglas (validadas en Zod y en el DTO de NestJS): `pais` obligatorio si hay
ubicación; lat/lng van juntas; rangos lat −90..90, lng −180..180,
radio 0.5..2000 km.

## Archivos

### Nuevos (Front)

| Archivo | Qué es |
|---|---|
| `src/features/subastas/components/LocationPicker.tsx` | Selector completo (mapa + listas mundiales + GPS). Controlado por `react-hook-form` vía `Controller`. |
| `src/features/subastas/components/MapaLeaflet.tsx` | Mapa puro `react-leaflet`: tiles OSM (mapa) + Esri (satélite) sin API key, con toggle de vista. Se importa con `dynamic(..., { ssr: false })`. |
| `src/features/subastas/data/ubicacionesMundo.ts` | Loaders con caché por módulo (puro, sin React) del dataset mundial. |
| `public/data/ubicaciones/**` | Dataset mundial estático (252 JSON). |
| `docs/seleccion-ubicacion.md` | Este documento. |

### Modificados (Front)

- `next.config.ts` — CSP con `ws://` + Nominatim, y `Permissions-Policy`
  con `geolocation=(self)`.
- `src/features/subastas/schemas/crearSubastaSchema.ts` — `ubicacionSchema`
  (validación + `normalizarUbicacion`).
- `src/features/subastas/types/index.ts` — `UbicacionEnvio` (payload) y
  `UbicacionEnvioForm` (estado del form).
- `src/features/subastas/components/CrearSubastaView.tsx` — integra el picker
  en el paso 1 y muestra Envío/Coordenadas/Cobertura en la revisión final.

### Modificados (Back)

- `src/modules/subastas/dto/create-subasta.dto.ts` — `UbicacionEnvioDto`
  anidada con `@ValidateNested` (necesaria: el `ValidationPipe` usa
  `forbidNonWhitelisted`). `UpdateSubastaDto` la hereda.
- `src/entities/Subastas.ts` — 7 columnas nuevas.
- `src/modules/subastas/subastas.service.ts` — mapea `dto.ubicacion` en el
  `em.create()`.

### Migración (¡EJECUTAR!)

- `src/migrations/002_ubicacion_subastas.sql` — **correr una vez en Supabase
  (SQL Editor)**. Idempotente. Sin esto el INSERT falla con "column does not
  exist".

## Reglas de arquitectura respetadas

- Todo vive en `features/subastas/` (solo las subastas lo usan).
- `data/` es TypeScript puro sin React; los JSON estáticos van en `public/`.
- El picker no conoce Zustand ni TanStack Query: estado del formulario vía
  `react-hook-form` (Controller) y las peticiones siguen saliendo por el
  `axiosClient` con `useCrearSubasta` al publicar.
- `MapaLeaflet` es "tonto": todo le llega por props; `LocationPicker` orquesta.

## Verificado

- `tsc --noEmit` limpio en Front y Back.
- `next build` de producción sin errores (incluye los 6 MB de datos en `public/`).

## Apéndice: cómo obtener una API key de mapa (si algún día se quiere CARTO o Mapbox)

**No es necesario para nada de lo que ya funciona** — la decisión actual es
keyless a propósito. Pero si algún día quieren los estilos de CARTO o los
mapas de Mapbox, estos son los pasos (los hace el dueño de la cuenta, nunca
se delegan credenciales a nadie):

1. **Crear la cuenta uno mismo**:
   - CARTO: <https://carto.com> → *Get started* → plan Free → confirmar
     email → en el dashboard, sección **API keys** copiar la key de basemaps.
   - Mapbox: <https://account.mapbox.com/auth/signup> → crear cuenta →
     *Access tokens* → *Create a token* (scope `styles:read`, `tiles:read`).
2. **Guardarla como variable de entorno del Front**, nunca escrita en el
   código (`.env.local`, que no se sube a git):
   ```bash
   # Front/.env.local
   NEXT_PUBLIC_MAPA_KEY=TU_KEY
   ```
   (El prefijo `NEXT_PUBLIC_` la expone al navegador: en un frontend TODA
   key es pública — asumirlo y usar planes con cuota dura y alertas.)
3. **Usarla desde el código**: `process.env.NEXT_PUBLIC_MAPA_KEY` en la URL
   del `TileLayer`, siguiendo el formato de URL con key que indique el
   panel del proveedor (cada uno cambia su formato; copiarlo del dashboard).
4. **Limitar la key por dominio** en el dashboard del proveedor
   (CARTO/Mapbox permiten restringir por *hostname*): así, aunque sea
   pública, solo sirve desde `livebid...` y no desde otras webs.
5. **Si la key protege algo del backend** (pagos, uploads), esa NUNCA va en
   `NEXT_PUBLIC_*`: se usa como variable de entorno del servidor y se
   consulta desde una ruta de API propia.

Recordatorio de costos: los mapas de pago facturan por *tile load*; un
olvido (key sin límite de dominio, sin alerta de gasto) se convierte en la
factura sorpresa. OSM + Esri keyless no tienen ese riesgo.

