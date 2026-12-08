"use client";

import { Suspense, useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuthStore } from "@/store/authStore";
import { toast } from "sonner";
import { obtenerMensajeError } from "@/utils/helpers/error-messages";
import { authService } from "@/api/services/authService";
import { axiosClient } from "@/api/config/axiosClient";
import { useQueryClient } from "@tanstack/react-query";
import { supabase, supabaseEstaConfigurado } from "@/lib/supabaseCliente";
import { RecuperarContrasenaModal } from "./RecuperarContrasenaModal";

function AuthForm() {
  const searchParams = useSearchParams();
  const mode = searchParams.get("mode");
  const router = useRouter();
  const login = useAuthStore((state) => state.login);
  const queryClient = useQueryClient();
  const [loading, setLoading] = useState(false);
  const [procesandoGoogle, setProcesandoGoogle] = useState(false);
  const [recuperando, setRecuperando] = useState(false);
  const [enviandoEnlace, setEnviandoEnlace] = useState(false);

  const [registroGooglePendiente, setRegistroGooglePendiente] = useState<{
    email: string;
    idSupabase: string;
  } | null>(null);
  const [rolGoogle, setRolGoogle] = useState<string | null>(null);
  const [registrandoConGoogle, setRegistrandoConGoogle] = useState(false);

  const [googleHabilitado, setGoogleHabilitado] = useState<boolean | null>(
    null,
  );

  useEffect(() => {
    if (!supabaseEstaConfigurado) return;
    let vivo = true;
    (async () => {
      try {
        const res = await fetch(
          `${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`,
          {
            headers: {
              apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
            },
          },
        );
        if (!res.ok) return;
        const cfg = await res.json();
        if (vivo) setGoogleHabilitado(cfg?.external?.google === true);
      } catch {

      }
    })();
    return () => {
      vivo = false;
    };
  }, []);

  const isLogin = mode !== "register";

  useEffect(() => {
    if (!supabaseEstaConfigurado) return;

    let vivo = true;
    (async () => {
      const { data } = await supabase.auth.getSession();
      const sesion = data.session;
      if (!vivo || !sesion) return;
      if (useAuthStore.getState().accessToken) {
        // FIX: una sesión vieja en localStorage bloqueaba el retorno de Google en silencio
        useAuthStore.getState().logout();
        queryClient.clear();
      }

      setProcesandoGoogle(true);
      try {

        const { data: estado } = await axiosClient.post<{
          existe: boolean;
        }>(
          "/auth/verificar-oauth",
          {},
          // FIX: el backend exige JWT; se envía el token de la sesión de Google/Supabase
          { headers: { Authorization: `Bearer ${sesion.access_token}` } },
        );

        if (!estado?.existe) {

          if (vivo) {
            setRegistroGooglePendiente({
              email: sesion.user.email ?? "",
              idSupabase: sesion.user.id,
            });
            toast.info("Elige tu rol para completar el registro", {
              description: "Tu cuenta de Google está lista; falta un paso.",
            });
          }
          return;
        }

        login(
          {
            id: sesion.user.id,
            nombre: (sesion.user.user_metadata?.full_name as string) ?? "",
            email: sesion.user.email ?? "",
            roles: [],
          },
          sesion.access_token,
          sesion.refresh_token,
        );

        const { data: sincronizado } = await axiosClient.post<{
          user: { id: string; nombre: string; email: string; roles: string[] };
        }>("/auth/sincronizar-oauth", {});
        if (sincronizado?.user) {
          login(
            {
              id: sincronizado.user.id,
              nombre: sincronizado.user.nombre,
              email: sincronizado.user.email,
              roles: sincronizado.user.roles,
            },
            sesion.access_token,
            sesion.refresh_token,
          );
        }

        queryClient.clear();
        toast.success("Sesión iniciada con Google");
        router.push("/");
      } catch (e) {
        toast.error(obtenerMensajeError(e));
      } finally {
        if (vivo) setProcesandoGoogle(false);
      }
    })();

    return () => {
      vivo = false;
    };
  }, [login, queryClient, router]);

  async function iniciarGoogle(accion: "login" | "register") {
    if (!supabaseEstaConfigurado) {
      toast.info(
        "El acceso con Google aún no está habilitado en esta instalación. " +
          "Configura NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY " +
          "en Front/.env.local (guía: docs/alcance-envio-pagos-auth.md).",
        { duration: 8000 },
      );
      return;
    }
    if (googleHabilitado === false) {
      toast.error(
        "Google no está habilitado en Supabase todavía. Actívalo en " +
          "Authentication → Sign In / Providers → Google.",
        { duration: 9000 },
      );
      return;
    }
    setProcesandoGoogle(true);
    try {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth?mode=${
            accion === "register" ? "register" : "login"
          }`,
          skipBrowserRedirect: true,
          queryParams: { prompt: "select_account" },
        },
      });
      if (error || !data.url) {
        const mensaje =
          accion === "register"
            ? "No se pudo iniciar el registro con Google: el proveedor no está " +
              "habilitado en Supabase (Authentication → Sign In / Providers)."
            : "No se pudo iniciar el login con Google: el proveedor no está " +
              "habilitado en Supabase (Authentication → Sign In / Providers).";
        toast.error(mensaje, { duration: 9000 });
        return;
      }
      window.location.assign(data.url);
    } finally {
      setProcesandoGoogle(false);
    }
  }

  function BotonGoogle({
    accion,
    etiqueta,
  }: {
    accion: "login" | "register";
    etiqueta: string;
  }) {
    return (
      <button
        type="button"
        onClick={() => void iniciarGoogle(accion)}
        disabled={procesandoGoogle || googleHabilitado === false}
        title={
          googleHabilitado === false
            ? "Habilita Google en Supabase → Authentication → Sign In / Providers (docs/guia-google-oauth.md)"
            : undefined
        }
        className="w-full py-4 border border-stone-300 hover:border-stone-900
                   bg-white text-stone-800 text-xs uppercase tracking-widest font-mono
                   transition-colors rounded-none cursor-pointer disabled:opacity-60
                   flex items-center justify-center gap-3"
      >
        {procesandoGoogle ? (
          accion === "register" ? (
            "Conectando tu cuenta…"
          ) : (
            "Completando acceso…"
          )
        ) : googleHabilitado === false ? (
          "Google no habilitado aún — ver guía en docs"
        ) : (
          <>
            <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
              <path fill="#4285F4" d="M23.5 12.3c0-.9-.1-1.7-.2-2.5H12v4.8h6.4a5.5 5.5 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.6-5.2 3.6-8.9z" />
              <path fill="#34A853" d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3c-1.1.7-2.5 1.2-4 1.2a7 7 0 0 1-6.6-4.8H1.4v3.1A12 12 0 0 0 12 24z" />
              <path fill="#FBBC05" d="M5.4 14.5a7.2 7.2 0 0 1 0-4.9V6.5H1.4a12 12 0 0 0 0 11z" />
              <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8L20 3.1A12 12 0 0 0 1.4 6.5l4 3.1A7 7 0 0 1 12 4.8z" />
            </svg>
            {etiqueta}
          </>
        )}
      </button>
    );
  }

  const toggleMode = () => {
    const novoEstado = !isLogin;
    router.replace(`/auth?mode=${novoEstado ? "login" : "register"}`, {
      scroll: false,
    });
  };

  async function confirmarRegistroGoogle() {
    if (!rolGoogle) {
      toast.error("Selecciona un rol para completar el registro.");
      return;
    }
    setRegistrandoConGoogle(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const sesion = sessionData.session;
      if (!sesion) {
        toast.error("Tu sesión de Google expiró. Vuelve a iniciarla.");
        setRegistroGooglePendiente(null);
        return;
      }

      const { data: sincronizado } = await axiosClient.post<{
        user: { id: string; nombre: string; email: string; roles: string[] };
      }>(
        "/auth/sincronizar-oauth",
        { rol: rolGoogle },
        // FIX: el backend exige JWT; token de la sesión de Google/Supabase
        { headers: { Authorization: `Bearer ${sesion.access_token}` } },
      );

      login(
        {
          id: sincronizado.user.id,
          nombre: sincronizado.user.nombre,
          email: sincronizado.user.email,
          roles: sincronizado.user.roles,
        },
        sesion.access_token,
        sesion.refresh_token,
      );

      queryClient.clear();
      toast.success(`¡Registro completado como ${rolGoogle}!`);
      router.push("/");
    } catch (e) {
      toast.error(obtenerMensajeError(e));
    } finally {
      setRegistrandoConGoogle(false);
    }
  }

  async function cancelarRegistroGoogle() {
    try {
      await supabase.auth.signOut();
    } catch {

    }
    useAuthStore.getState().logout();
    queryClient.clear();
    setRolGoogle(null);
    setRegistroGooglePendiente(null);
    toast.info("Registro cancelado. No se creó ninguna cuenta.");
  }

  async function enviarEnlaceMagico() {
    if (!supabaseEstaConfigurado) {
      toast.info(
        "El acceso por enlace requiere configurar Supabase en Front/.env.local.",
        { duration: 8000 },
      );
      return;
    }
    const email = form.email.trim();
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      toast.error("Escribe tu correo en el campo de arriba y vuelve a pulsar.");
      return;
    }
    setEnviandoEnlace(true);
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          emailRedirectTo: `${window.location.origin}/auth?mode=login`,
        },
      });
      if (error) {
        toast.error(
          "No pudimos enviar el enlace. Espera un momento e inténtalo de nuevo.",
        );
        return;
      }
      toast.success(
        "Enlace enviado. Revisa tu correo (y spam) y ábrelo para entrar.",
        { duration: 9000 },
      );
    } finally {
      setEnviandoEnlace(false);
    }
  }

  const [form, setForm] = useState({
    email: "",
    password: "",
    name: "",
    rol: "Comprador",
    phone: "",
  });

  const rolesDisponibles = [
    {
      id: "Comprador",
      label: "Comprador",
      desc: "Participa y puja en lotes activos",
    },
    {
      id: "Subastador",
      label: "Subastador",
      desc: "Publica y gestiona colecciones",
    },
    { id: "Usuario", label: "Híbrido", desc: "Acceso total a ambos perfiles" },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (isLogin) {
        const data = await authService.login(form.email, form.password);
        queryClient.clear();
        login(
          { id: data.userId, nombre: form.name, email: form.email, roles: [] },
          data.access_token,
          data.refresh_token,
        );
        toast.success("Sesión iniciada");
      } else {
        await authService.register({
          nombre_completo: form.name,
          correo: form.email,
          contraseña: form.password,
          telefono: form.phone,
          rol: form.rol as "Comprador" | "Subastador" | "Usuario",
        });
        toast.success("Cuenta creada. Inicia sesión.");
        router.replace("/auth?mode=login", { scroll: false });
      }
      router.push("/");
    } catch (err) {
      toast.error(obtenerMensajeError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F9F8F6] text-stone-900 flex items-center justify-center p-6 selection:bg-stone-900 selection:text-white">
      <div className="w-full max-w-5xl bg-white border border-stone-200 shadow-xl grid grid-cols-1 md:grid-cols-2 overflow-hidden relative">
        <div className="p-10 md:p-14 flex flex-col justify-between bg-stone-900 text-white relative overflow-hidden min-h-120">
          <AnimatePresence mode="wait">
            <motion.div
              key={isLogin ? "left-login" : "left-register"}
              initial={{ opacity: 0, x: -15 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 15 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col justify-between h-full"
            >
              <div>
                <Link
                  href="/"
                  className="font-mono text-xs uppercase tracking-[0.3em] text-stone-400 block mb-12"
                >
                  LIVEBID STUDIO
                </Link>
                <h2 className="text-3xl md:text-4xl font-serif font-light leading-tight">
                  {isLogin
                    ? "Acceso exclusivo a salas de puja."
                    : "Configura tu perfil híbrido en la plataforma."}
                </h2>
                <p className="mt-4 text-stone-400 text-sm font-light leading-relaxed">
                  {isLogin
                    ? "Introduce tus credenciales para gestionar tus pujas en curso y supervisar lotes en tiempo real."
                    : "Selecciona tu perfil principal de participación para adaptar tu experiencia y herramientas operativas."}
                </p>
              </div>
              <div className="mt-12 pt-8 border-t border-stone-800 flex items-center justify-between">
                <span className="text-xs font-mono text-stone-400">
                  {isLogin ? "¿No tienes cuenta?" : "¿Ya estás registrado?"}
                </span>
                <button
                  onClick={toggleMode}
                  className="text-xs font-mono uppercase tracking-widest text-white hover:text-stone-300 underline underline-offset-4 cursor-pointer transition-colors"
                >
                  {isLogin ? "Registrarse" : "Iniciar Sesión"}
                </button>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="p-10 md:p-14 flex flex-col justify-center bg-white relative min-h-130">
          <AnimatePresence mode="wait">
            {registroGooglePendiente ? (
              <motion.div
                key="form-rol-google"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                className="space-y-6"
              >
                <div>
                  <h3 className="text-2xl font-serif font-normal text-stone-900">
                    Completa tu registro
                  </h3>
                  <p className="text-xs font-mono text-stone-500 mt-1 uppercase tracking-wider">
                    Cuenta de Google: {registroGooglePendiente.email}
                  </p>
                  <p className="text-sm text-stone-600 mt-3 leading-relaxed">
                    Falta el último paso: elige el rol con el que usarás
                    LiveBid. No se creará ninguna cuenta hasta que lo
                    confirmes.
                  </p>
                </div>

                <div className="space-y-3">
                  {rolesDisponibles.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setRolGoogle(r.id)}
                      className={`w-full text-left px-4 py-4 border transition-colors cursor-pointer ${
                        rolGoogle === r.id
                          ? "border-stone-900 bg-stone-50"
                          : "border-stone-200 hover:border-stone-400"
                      }`}
                    >
                      <span className="flex items-center justify-between">
                        <span className="text-sm font-medium text-stone-900">
                          {r.label}
                        </span>
                        {rolGoogle === r.id && (
                          <span className="font-mono text-[10px] uppercase tracking-widest text-stone-900">
                            ✓ Elegido
                          </span>
                        )}
                      </span>
                      <span className="block text-xs text-stone-500 mt-1">
                        {r.desc}
                      </span>
                    </button>
                  ))}
                </div>

                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() => void confirmarRegistroGoogle()}
                    disabled={!rolGoogle || registrandoConGoogle}
                    className="w-full py-4 bg-stone-900 hover:bg-stone-800 text-white text-xs uppercase tracking-widest font-mono transition-colors rounded-none cursor-pointer disabled:opacity-50"
                  >
                    {registrandoConGoogle
                      ? "Creando cuenta…"
                      : "Confirmar registro"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void cancelarRegistroGoogle()}
                    disabled={registrandoConGoogle}
                    className="w-full py-3 border border-stone-300 hover:border-stone-900 text-stone-600 hover:text-stone-900 text-xs uppercase tracking-widest font-mono transition-colors rounded-none cursor-pointer disabled:opacity-50"
                  >
                    Cancelar registro
                  </button>
                </div>
              </motion.div>
            ) : isLogin ? (
              <motion.form
                key="form-login"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                onSubmit={handleSubmit}
                className="space-y-6"
              >
                <div>
                  <h3 className="text-2xl font-serif font-normal text-stone-900">
                    Iniciar Sesión
                  </h3>
                  <p className="text-xs font-mono text-stone-500 mt-1 uppercase tracking-wider">
                    Ingresa tus datos de acceso
                  </p>
                </div>
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-mono uppercase tracking-widest text-stone-600 mb-2">
                      Correo electrónico
                    </label>
                    <input
                      type="email"
                      required
                      value={form.email}
                      onChange={(e) =>
                        setForm({ ...form, email: e.target.value })
                      }
                      placeholder="usuario@dominio.com"
                      className="w-full bg-stone-50 border border-stone-200 px-4 py-3 text-stone-900 text-sm focus:outline-none focus:border-stone-900 transition-colors rounded-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-mono uppercase tracking-widest text-stone-600 mb-2">
                      Contraseña
                    </label>
                    <input
                      type="password"
                      required
                      value={form.password}
                      onChange={(e) =>
                        setForm({ ...form, password: e.target.value })
                      }
                      placeholder="••••••••"
                      className="w-full bg-stone-50 border border-stone-200 px-4 py-3 text-stone-900 text-sm focus:outline-none focus:border-stone-900 transition-colors rounded-none"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setRecuperando(true)}
                    className="text-[11px] font-mono uppercase tracking-widest text-stone-400
                               hover:text-stone-900 underline underline-offset-4 transition-colors cursor-pointer"
                  >
                    ¿Olvidaste tu contraseña?
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={loading || procesandoGoogle}
                  className="w-full py-4 bg-stone-900 hover:bg-stone-800 text-white text-xs uppercase tracking-widest font-mono transition-colors rounded-none cursor-pointer disabled:opacity-50"
                >
                  {loading ? "Conectando..." : "Entrar a la Sala"}
                </button>

                <div className="flex items-center gap-3">
                  <span className="flex-1 h-px bg-stone-200" />
                  <span className="font-mono text-[9px] uppercase tracking-widest text-stone-400">
                    o
                  </span>
                  <span className="flex-1 h-px bg-stone-200" />
                </div>
                <BotonGoogle accion="login" etiqueta="Continuar con Google" />
              </motion.form>
            ) : (
              <motion.form
                key="form-register"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                onSubmit={handleSubmit}
                className="space-y-4"
              >
                <div>
                  <h3 className="text-2xl font-serif font-normal text-stone-900">
                    Crear Cuenta
                  </h3>
                  <p className="text-xs font-mono text-stone-500 mt-1 uppercase tracking-wider">
                    Registro de usuario híbrido
                  </p>
                </div>
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-mono uppercase tracking-widest text-stone-600 mb-1">
                      Nombre completo
                    </label>
                    <input
                      type="text"
                      required
                      value={form.name}
                      onChange={(e) =>
                        setForm({ ...form, name: e.target.value })
                      }
                      placeholder="Tu Nombre"
                      className="w-full bg-stone-50 border border-stone-200 px-3.5 py-2 text-stone-900 text-sm focus:outline-none focus:border-stone-900 transition-colors rounded-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-mono uppercase tracking-widest text-stone-600 mb-1">
                      Correo electrónico
                    </label>
                    <input
                      type="email"
                      required
                      value={form.email}
                      onChange={(e) =>
                        setForm({ ...form, email: e.target.value })
                      }
                      placeholder="usuario@dominio.com"
                      className="w-full bg-stone-50 border border-stone-200 px-3.5 py-2 text-stone-900 text-sm focus:outline-none focus:border-stone-900 transition-colors rounded-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-mono uppercase tracking-widest text-stone-600 mb-1">
                      Telefono
                    </label>
                    <input
                      type="tel"
                      required
                      value={form.phone}
                      onChange={(e) =>
                        setForm({ ...form, phone: e.target.value })
                      }
                      placeholder="1234567890"
                      className="w-full bg-stone-50 border border-stone-200 px-3.5 py-2 text-stone-900 text-sm focus:outline-none focus:border-stone-900 transition-colors rounded-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-mono uppercase tracking-widest text-stone-600 mb-1">
                      Contraseña
                    </label>
                    <input
                      type="password"
                      required
                      value={form.password}
                      onChange={(e) =>
                        setForm({ ...form, password: e.target.value })
                      }
                      placeholder="••••••••"
                      className="w-full bg-stone-50 border border-stone-200 px-3.5 py-2 text-stone-900 text-sm focus:outline-none focus:border-stone-900 transition-colors rounded-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-mono uppercase tracking-widest text-stone-600 mb-2">
                      Selecciona tu Rol Principal
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {rolesDisponibles.map((r) => {
                        const activo = form.rol === r.id;
                        return (
                          <button
                            type="button"
                            key={r.id}
                            onClick={() => setForm({ ...form, rol: r.id })}
                            className={`p-3 text-left border transition-all cursor-pointer flex flex-col justify-between ${activo ? "border-stone-900 bg-stone-900 text-white shadow-sm" : "border-stone-200 bg-stone-50 text-stone-800 hover:border-stone-400"}`}
                          >
                            <span className="font-mono text-[11px] uppercase tracking-wider font-semibold block">
                              {r.label}
                            </span>
                            <span
                              className={`text-[9px] font-light mt-1 line-clamp-1 ${activo ? "text-stone-300" : "text-stone-500"}`}
                            >
                              {r.desc}
                            </span>{" "}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3.5 bg-stone-900 hover:bg-stone-800 text-white text-xs uppercase tracking-widest font-mono transition-colors rounded-none cursor-pointer mt-1 disabled:opacity-50"
                >
                  {loading ? "Registrando..." : "Completar Registro"}
                </button>

                <div className="flex items-center gap-3 pt-1">
                  <span className="flex-1 h-px bg-stone-200" />
                  <span className="font-mono text-[9px] uppercase tracking-widest text-stone-400">
                    o
                  </span>
                  <span className="flex-1 h-px bg-stone-200" />
                </div>
                <BotonGoogle accion="register" etiqueta="Registrarme con Google" />
                <p className="text-[11px] text-stone-500 text-center leading-relaxed">
                  Tras elegir tu cuenta de Google, seleccionarás el rol con el
                  que usarás la plataforma para completar el alta.
                </p>
              </motion.form>
            )}
          </AnimatePresence>
        </div>
      </div>

      <RecuperarContrasenaModal
        abierta={recuperando}
        onCerrar={() => setRecuperando(false)}
      />
    </div>
  );
}

export function AuthScreen() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-stone-100 text-stone-400">
          Cargando...
        </div>
      }
    >
      <AuthForm />
    </Suspense>
  );
}
