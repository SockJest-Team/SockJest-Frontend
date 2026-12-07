"use client";

/**
 * RecuperarContrasenaModal — recuperación con OTP (código de 6 dígitos).
 *
 * Paso 1: pides el código → POST /auth/recuperar-contrasena (el backend
 *         genera el código con Supabase y lo envía por correo).
 * Paso 2: escribes el código + la nueva contraseña → se verifica con
 *         Supabase (verifyOTP tipo "recovery") y se cambia (updateUser).
 *
 * El código lo verifica SUPABASE, no nosotros: no viaja ninguna contraseña
 * por nuestros endpoints.
 */

import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { toast } from "sonner";
import { axiosClient } from "@/api/config/axiosClient";
import { supabase, supabaseEstaConfigurado } from "@/lib/supabaseCliente";
import { obtenerMensajeError } from "@/utils/helpers/error-messages";

interface PropsRecuperar {
  abierta: boolean;
  onCerrar: () => void;
}

const CLASE_INPUT =
  "w-full bg-stone-50 border border-stone-200 px-4 py-3 text-stone-900 text-sm " +
  "focus:outline-none focus:border-stone-900 transition-colors rounded-none";

export function RecuperarContrasenaModal({
  abierta,
  onCerrar,
}: PropsRecuperar) {
  const [paso, setPaso] = useState<1 | 2>(1);
  const [correo, setCorreo] = useState("");
  const [codigo, setCodigo] = useState("");
  const [nuevaContrasena, setNuevaContrasena] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const [enviando, setEnviando] = useState(false);

  function cerrarYReiniciar() {
    setPaso(1);
    setCorreo("");
    setCodigo("");
    setNuevaContrasena("");
    setConfirmacion("");
    onCerrar();
  }

  async function pedirCodigo(e: React.FormEvent) {
    e.preventDefault();
    setEnviando(true);
    try {
      await axiosClient.post("/auth/recuperar-contrasena", { correo });
      toast.success("Si el correo está registrado, recibirás un código.");
      setPaso(2);
    } catch (err) {
      toast.error(obtenerMensajeError(err));
    } finally {
      setEnviando(false);
    }
  }

  async function restablecer(e: React.FormEvent) {
    e.preventDefault();

    if (codigo.trim().length !== 6) {
      toast.error("El código tiene 6 dígitos.");
      return;
    }
    if (nuevaContrasena.length < 6) {
      toast.error("La nueva contraseña debe tener al menos 6 caracteres.");
      return;
    }
    if (nuevaContrasena !== confirmacion) {
      toast.error("Las contraseñas no coinciden.");
      return;
    }

    setEnviando(true);
    try {
      // 1) Verificar el código OTP contra Supabase (tipo "recovery").
      const { data, error } = await supabase.auth.verifyOtp({
        email: correo,
        token: codigo.trim(),
        type: "recovery",
      });
      if (error || !data.session) {
        toast.error(
          error?.message?.includes("expired")
            ? "El código expiró. Pide uno nuevo."
            : "Código incorrecto. Revísalo e intenta de nuevo.",
        );
        return;
      }

      // 2) Con la sesión temporal del OTP, cambiar la contraseña.
      const { error: errorCambio } = await supabase.auth.updateUser({
        password: nuevaContrasena,
      });
      if (errorCambio) {
        toast.error("No pudimos cambiar la contraseña: " + errorCambio.message);
        return;
      }

      toast.success("Contraseña restablecida. Inicia sesión con la nueva.");
      cerrarYReiniciar();
    } catch (err) {
      toast.error(obtenerMensajeError(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <AnimatePresence>
      {abierta && (
        <>
          <motion.div
            key="overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !enviando && cerrarYReiniciar()}
            className="fixed inset-0 bg-stone-900/50 z-40"
          />
          <motion.div
            key="modal-recuperar"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 30 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="fixed inset-x-4 top-[10vh] md:inset-x-0 md:mx-auto max-w-md
                       bg-white border border-stone-200 shadow-2xl z-50"
          >
            <div className="bg-stone-900 text-white p-6">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-[0.3em] text-stone-400">
                  RECUPERAR CONTRASEÑA
                </span>
                <button
                  onClick={() => !enviando && cerrarYReiniciar()}
                  className="text-stone-400 hover:text-white text-lg"
                  aria-label="Cerrar"
                >
                  ✕
                </button>
              </div>
              <p className="font-mono text-[10px] uppercase tracking-widest text-stone-400 mt-3">
                Paso {paso} de 2 ·{" "}
                {paso === 1 ? "tu correo" : "código y nueva contraseña"}
              </p>
            </div>

            <div className="p-6 md:p-8">
              {!supabaseEstaConfigurado ? (
                <p className="text-sm text-stone-600 font-light leading-relaxed">
                  La recuperación de contraseña está en configuración en este
                  momento. Contacta al administrador de la plataforma.
                </p>
              ) : paso === 1 ? (
                <form onSubmit={pedirCodigo} className="space-y-4">
                  <p className="text-sm text-stone-600 font-light leading-relaxed">
                    Te enviaremos un código de 6 dígitos a tu correo. Vence en
                    10 minutos y sirve para una sola vez.
                  </p>
                  <div>
                    <label className="block text-[10px] font-mono uppercase tracking-widest text-stone-500 mb-1.5">
                      Correo de tu cuenta
                    </label>
                    <input
                      type="email"
                      required
                      value={correo}
                      onChange={(e) => setCorreo(e.target.value)}
                      placeholder="usuario@dominio.com"
                      className={CLASE_INPUT}
                      disabled={enviando}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={enviando}
                    className="w-full py-3.5 bg-stone-900 hover:bg-stone-800
                               disabled:opacity-60 text-white font-mono text-xs
                               uppercase tracking-widest transition-colors"
                  >
                    {enviando ? "Enviando…" : "Enviar código"}
                  </button>
                </form>
              ) : (
                <form onSubmit={restablecer} className="space-y-4">
                  <div>
                    <label className="block text-[10px] font-mono uppercase tracking-widest text-stone-500 mb-1.5">
                      Código de 6 dígitos (enviado a {correo})
                    </label>
                    <input
                      value={codigo}
                      onChange={(e) =>
                        setCodigo(e.target.value.replace(/\D/g, "").slice(0, 6))
                      }
                      inputMode="numeric"
                      placeholder="123456"
                      className={`${CLASE_INPUT} font-mono text-lg tracking-[0.4em]`}
                      disabled={enviando}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono uppercase tracking-widest text-stone-500 mb-1.5">
                      Nueva contraseña
                    </label>
                    <input
                      type="password"
                      required
                      value={nuevaContrasena}
                      onChange={(e) => setNuevaContrasena(e.target.value)}
                      placeholder="••••••••"
                      className={CLASE_INPUT}
                      disabled={enviando}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono uppercase tracking-widest text-stone-500 mb-1.5">
                      Confirmar nueva contraseña
                    </label>
                    <input
                      type="password"
                      required
                      value={confirmacion}
                      onChange={(e) => setConfirmacion(e.target.value)}
                      placeholder="••••••••"
                      className={CLASE_INPUT}
                      disabled={enviando}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={enviando}
                    className="w-full py-3.5 bg-stone-900 hover:bg-stone-800
                               disabled:opacity-60 text-white font-mono text-xs
                               uppercase tracking-widest transition-colors"
                  >
                    {enviando ? "Restableciendo…" : "Restablecer contraseña"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaso(1)}
                    disabled={enviando}
                    className="w-full text-[10px] font-mono uppercase tracking-widest
                               text-stone-400 hover:text-stone-700 underline underline-offset-4"
                  >
                    Volver a pedir el código a otro correo
                  </button>
                </form>
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
