# Alcance de envío, checkout del ganador, Stripe, Google y OTP

Ronda de implementación: **selector de alcance de envío en tres modos**,
**fix del mapa sobre la dashboard (z-index)**, **envío visible en el
catálogo**, **checkout del ganador con validación de alcance en el
backend**, **pasarela de pagos Stripe (modo test y live)**, **login con
Google (gratis)** y **recuperación de contraseña con código OTP**.

---

## 1. Alcance de envío (tres modos) al publicar

`AlcanceEnvioPicker` sustituye al LocationPicker en "Publicar Nuevo Lote":

| Modo | Qué pide | Columnas |
|---|---|---|
| **Internacional** | Nada — se puede recibir en cualquier país | `alcance_envio='Internacional'` |
| **Nacional · todo el país** | El país al que se envía | `+ pais_envio` |
| **Nacional · regiones** | El país + lista de zonas (departamentos enteros o municipios concretos) | `+ subasta_zonas_envio` |

- Cada zona agregada aparece como **chip con el icono de ubicación actual**
  y como **pin en el mapa** (que vuela hasta ella).
- Departamentos completos: sin elegir ciudad. Solo un municipio: eligiendo
  ciudad (el `codigo` queda como `"ANT:Medellín"`).
- El backend **vuelve a validar coherencia** al crear/editar: país
  obligatorio en modos nacionales, ≥1 zona en regiones, sin duplicados
  (`validarCoherenciaAlcance`), y las zonas se guardan en la misma
  transacción.

Archivos: `AlcanceEnvioPicker.tsx`, `EtiquetaEnvio.tsx`, schema
`crearSubastaSchema.ts` (`alcanceEnvio` + `normalizarAlcanceEnvio`),
DTO `create-subasta.dto.ts` (`AlcanceEnvioDto` + `ZonaEnvioDto`).

## 2. Fix del render: el mapa tapaba la dashboard

**Síntoma**: al hacer scroll con el mapa en pantalla, este se ponía
ENCIMA de la navbar y los botones de la dashboard (los ocultaba).

**Causa**: los paneles internos de Leaflet usan z-index 400–700 y, si el
contenedor no crea contexto de apilado, "escapan" y compiten a nivel
global contra la navbar (`z-50`).

**Fix** (en `globals.css`, aplica a todos los mapas de la app):

```css
.leaflet-container { isolation: isolate; z-index: 0; }
```

Todo el subárbol del mapa queda encerrado en z-index 0: nunca más tapa
navbar, dropdowns ni modales.

## 3. Catálogo: el envío visible antes de entrar

- `CardSubasta` muestra la etiqueta de alcance en cada tarjeta:
  🌍 *Envío internacional* / 📍 *Envío: Colombia · todo el país* /
  📍 *Envío: Colombia · 3 zonas* (con `title` listando los nombres).
- `SubastaDetalleView` muestra la etiqueta + los nombres de las zonas.

## 4. Checkout del ganador: envío + pago (validado por el backend)

`CheckoutModal` pasa a tener **dos pasos**:

1. **Envío** — `DefinirEnvioStep`: país → departamento → ciudad → dirección,
   **restringido al alcance** de la subasta:
   - Internacional → país libre (250 países).
   - NacionalTodo → país fijado.
   - NacionalRegiones → solo los departamentos/municipios de la lista
     (departamento completo ⇒ cualquier municipio suyo; municipio concreto
     ⇒ solo ese).
2. **Pago** — Stripe (si está activo) o la pasarela simulada.

**La validación de UX no basta**: si alguien manipula la request y pide
recibir en **USA** una subasta que se creó para **Colombia**, el backend
responde `ENVIO_FUERA_DE_ALCANCE` (400) — ver `definirEnvio()` en
`subastas.service.ts`. También exige ser el ganador, subasta `Finalizada`
y envío único.

Endpoints nuevos:

| Método | Ruta | Qué hace |
|---|---|---|
| POST | `/subastas/:id/envio` | El ganador define la dirección (valida alcance) |
| GET | `/subastas/:id/envio` | Consulta el envío (ganador o subastador) |
| GET | `/pagos/config` | Configuración pública de pasarelas |
| POST | `/pagos/:id/stripe/intento` | Crea/reutiliza el PaymentIntent |
| POST | `/pagos/:id/stripe/verificar` | Verifica en Stripe y cierra el pago |
| POST | `/auth/recuperar-contrasena` | Envía el código OTP al correo |
| POST | `/auth/sincronizar-oauth` | Crea el perfil en el primer login social |

## 5. Pasarela de pagos Stripe (test y live con la misma variable)

La plataforma ya tenía la pasarela **simulada** (tarjeta/PSE/Nequi, patrón
adapter). Ahora existe `PasarelaStripeAdapter`: **si el backend no tiene
`STRIPE_SECRET_KEY`, todo sigue igual (simulada)**; si la tiene, el
checkout muestra el **Payment Element** de Stripe (tarjetas + los métodos
globales que Stripe active según la cuenta).

- **Modo pruebas** (gratis, no mueve dinero): key `sk_test_…` del
  dashboard → en el checkout se muestra el badge "MODO PRUEBAS" y la
  tarjeta de prueba `4242 4242 4242 4242` (rechazo: `4000 0000 0000 9995`).
- **Modo real** (cobra de verdad): al completar la activación de la
  cuenta Stripe (datos de negocio + banco) la key pasa a `sk_live_…` —
  **con solo cambiar la key, toda la plataforma cobra de verdad**, sin
  tocar código.
- La tarjeta **nunca** pasa por el backend: va directa de Stripe al
  navegador (PCI del lado de Stripe); el backend solo crea el intent y
  verifica el resultado con la llave secreta.
- Cada pago guarda `pasarela` ('Simulada'/'Stripe'), `stripe_intent_id` y
  `modo_pasarela` ('test'/'live') — visible en "Mis pagos".

## 6. Login con Google (gratis) y recuperación con OTP

Ambos usan **Supabase** (la plataforma ya autentica con Supabase):
los tokens que emite Supabase tras el OAuth son los mismos JWT que ya
usaba la app — cero cambios en guards.

- **Google**: el botón "Continuar con Google" llama a
  `supabase.auth.signInWithOAuth`. Al volver del redirect, el front
  guarda la sesión y llama a `POST /auth/sincronizar-oauth`, que crea la
  fila en `usuarios` con rol Comprador si es el primer login (usa los
  datos del perfil de Google vía API admin, no lo que envíe el cliente).
- **OTP**: "¿Olvidaste tu contraseña?" → 1) el backend pide a Supabase un
  código `recovery` (`generateLink`) y lo **envía por correo con la
  plantilla propia** (Resend); la respuesta es idéntica exista o no el
  correo (no se filtran cuentas). 2) El usuario escribe el código y la
  nueva contraseña; **el código lo verifica Supabase** (`verifyOtp`,
  tipo `recovery`, vence en 10 min, un solo uso) y la contraseña se
  cambia con `updateUser`. Si no hay `RESEND_API_KEY`, el email se
  omite (no-op) y el código queda en la consola del backend — útil en
  desarrollo.

## 7. Variables de entorno

**Back** (ver `.env.example` nuevo):
```
STRIPE_SECRET_KEY=sk_test_…     # vacío = pasarela simulada
STRIPE_PUBLISHABLE_KEY=pk_test_…
RESEND_API_KEY=…                # correos (opcional en dev)
```

**Front** (ver `.env.local.example` nuevo):
```
NEXT_PUBLIC_SUPABASE_URL=https://kshrbobyozqyydzzlfps.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=…
```
Sin estas dos, el botón de Google no aparece y el modal de recuperación
avisa que está en configuración (nada se rompe).

### Activar Google paso a paso (gratis)
1. <https://console.cloud.google.com> → nuevo proyecto → *APIs & Services*
   → *Credentials* → *Create credentials* → *OAuth client ID* → tipo
   **Web application**.
2. En "Authorized redirect URIs" añadir la URL que indica Supabase:
   `https://kshrbobyozqyydzzlfps.supabase.co/auth/v1/callback`.
3. Copiar el **Client ID** y el **Client Secret** de Google.
4. Supabase → *Authentication* → *Providers* → *Google* → habilitar y
   pegar ID/Secret → guardar.
5. Probar: botón "Continuar con Google" en el login.

### Activar Stripe paso a paso
1. <https://dashboard.stripe.com> (registro gratis) → *Developers* →
   *API keys* → copiar **Secret key** (`sk_test_…`) y **Publishable key**
   (`pk_test_…`).
2. Pegarlas en `Back/.env` (STRIPE_SECRET_KEY / STRIPE_PUBLISHABLE_KEY) y
   reiniciar el backend.
3. Ya está: el checkout mostrará el formulario real en modo pruebas
   (badge ámbar "Modo pruebas" + tarjetas de test sugeridas).
4. Para cobrar de verdad: activar la cuenta de Stripe (negocio + banco) y
   reemplazar las keys por las `sk_live_…`/`pk_live_…`.

## 8. Migración (¡EJECUTAR!)

`src/migrations/003_alcance_envio.sql` — añade `alcance_envio` y
`pais_envio` a `subastas`, crea `subasta_zonas_envio` y `envios_pedidos`,
y añade a `pagos` las columnas de Stripe. Idempotente (IF NOT EXISTS),
ejecutar UNA VEZ en Supabase (SQL Editor). Las subastas existentes quedan
como `Internacional` por defecto.

## 9. Verificado

- `tsc --noEmit` limpio en Front y Back.
- `next build` y `nest build` sin errores.
- La pasarela simulada sigue funcionando igual cuando no hay key de Stripe
  (comprobado en el flujo del CheckoutModal: `config.stripe === false`).

## 10. Archivos de la ronda

Nuevos: `AlcanceEnvioPicker.tsx`, `EtiquetaEnvio.tsx`,
`DefinirEnvioStep.tsx`, `StripePagoStep.tsx`,
`RecuperarContrasenaModal.tsx`, `supabaseCliente.ts`,
`SubastaZonasEnvio.ts`, `EnviosPedidos.ts`, `pasarela-stripe.adapter.ts`,
`crear-envio.dto.ts`, `recuperar-contrasena.dto.ts`,
`003_alcance_envio.sql`, `.env.example` (back), `.env.local.example`
(front).

Modificados: `Subastas.ts`, `Pagos.ts`, `entities.module.ts`,
`create-subasta.dto.ts`, `subastas.service.ts`, `subastas.controller.ts`,
`subastas.module.ts`, `pagos.service.ts`, `pagos.controller.ts`,
`pagos.module.ts`, `auth.service.ts`, `auth.controller.ts`,
`auth.module.ts`, `email.service.ts`, `notifications.gateway.ts`,
`error-codes.ts`, `package.json` (stripe) · `types/index.ts`,
`crearSubastaSchema.ts`, `MapaLeaflet.tsx` (marcadores múltiples),
`CrearSubastaView.tsx`, `CardSubasta.tsx`, `SubastaDetalleView.tsx`,
`CheckoutModal.tsx`, `PagosView.tsx`, `AuthScreen.tsx`,
`subastaService.ts`, `pagoService.ts`, `next.config.ts` (CSP Stripe),
`globals.css` (fix z-index), `package.json` (@stripe/*, @supabase/supabase-js).
