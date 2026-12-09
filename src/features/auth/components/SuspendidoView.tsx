"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { axiosClient } from "@/api/config/axiosClient";
import { useAuthStore } from "@/store/authStore";
import { obtenerMensajeError } from "@/utils/helpers/error-messages";
import type { DetallesSuspension } from "@/api/services/authService";

export function SuspendidoView() {
  const router = useRouter();
  const [detalles, setDetalles] = useState<DetallesSuspension>({});
  const [tieneToken, setTieneToken] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [correo, setCorreo] = useState("");
  const [loading, setLoading] = useState(false);
  const [enviada, setEnviada] = useState(false);

  useEffect(() => {
    try {
      setDetalles(
        JSON.parse(sessionStorage.getItem("suspension-detalles") ?? "{}"),
      );
    } catch {
      setDetalles({});
    }
    setTieneToken(Boolean(useAuthStore.getState().accessToken));
  }, []);

  const baneado = detalles.estado === "Bloqueado";
  const titulo = baneado ? "Cuenta baneada" : "Cuenta suspendida";
  const descripcion = baneado
    ? "Tu cuenta fue baneada por un administrador."
    : detalles.estado === "Suspendido"
      ? "Tu cuenta está suspendida temporalmente."
      : "Tu cuenta no está disponible en este momento. Si crees que es un error, puedes enviar una apelación para que un administrador la revise.";

  const enviarApelacion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!motivo.trim()) return;
    setLoading(true);
    try {
      if (tieneToken) {
        await axiosClient.post("/apelaciones", { motivo });
      } else {
        await axiosClient.post("/apelaciones/publica", {
          correo: correo.trim(),
          motivo,
        });
      }
      toast.success("Apelación enviada. Un administrador la revisará.");
      setEnviada(true);
    } catch (err) {
      const data = (
        err as { response?: { data?: { code?: string } } }
      )?.response?.data;
      if (data?.code === "APELACION_DUPLICADA") {
        toast.error("Ya tienes una apelación en revisión.");
      } else {
        toast.error(obtenerMensajeError(err));
      }
    } finally {
      setLoading(false);
    }
  };

  const cerrarSesion = () => {
    useAuthStore.getState().logout();
    sessionStorage.removeItem("suspension-detalles");
    router.push("/auth");
  };

  return (
    <div className="min-h-screen grid place-items-center bg-stone-50 px-6">
      <div className="max-w-md w-full bg-white p-8 rounded-xl border border-stone-200 shadow-sm">
        <h1 className="text-2xl font-serif text-stone-900 mb-2">{titulo}</h1>
        <p className="text-sm text-stone-500 mb-6">{descripcion}</p>

        {detalles.motivo ? (
          <div className="mb-4 border border-stone-200 rounded-lg bg-stone-50 p-4">
            <p className="text-[10px] font-mono uppercase tracking-widest text-stone-400 mb-1">
              Motivo
            </p>
            <p className="text-sm text-stone-700">{detalles.motivo}</p>
          </div>
        ) : null}

        {detalles.fechaEstado ? (
          <p className="text-xs font-mono text-stone-400 mb-6">
            Desde: {new Date(detalles.fechaEstado).toLocaleString("es-CO")}
          </p>
        ) : null}

        {enviada ? (
          <p className="text-sm text-stone-600 border border-stone-200 rounded-lg bg-stone-50 p-4">
            Tu apelación fue enviada. Un administrador la revisará y te
            notificará la decisión.
          </p>
        ) : (
          <form onSubmit={enviarApelacion} className="space-y-4">
            {!tieneToken ? (
              <input
                type="email"
                value={correo}
                onChange={(e) => setCorreo(e.target.value)}
                placeholder="Correo de tu cuenta"
                className="w-full bg-stone-50 border border-stone-200 px-3 py-2 text-sm
                           text-stone-900 rounded-lg focus:outline-none
                           focus:border-stone-900"
                required
              />
            ) : null}
            <textarea
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              rows={4}
              placeholder="Explica por qué debería ser reactivada tu cuenta..."
              className="w-full bg-stone-50 border border-stone-200 px-3 py-2 text-sm
                         text-stone-900 rounded-lg focus:outline-none
                         focus:border-stone-900 resize-none"
              required
            />
            <button
              type="submit"
              disabled={loading || enviada}
              className="w-full py-3 bg-stone-900 text-white text-xs uppercase tracking-widest font-mono rounded-lg hover:bg-stone-800 disabled:opacity-50"
            >
              {loading ? "Enviando..." : "Enviar Apelación"}
            </button>
          </form>
        )}

        <button
          type="button"
          onClick={cerrarSesion}
          className="mt-6 w-full py-2.5 border border-stone-300 text-stone-600 text-[10px]
                     uppercase tracking-widest font-mono rounded-lg hover:border-stone-900
                     hover:text-stone-900 transition-colors"
        >
          Cerrar sesión
        </button>
      </div>
    </div>
  );
}
