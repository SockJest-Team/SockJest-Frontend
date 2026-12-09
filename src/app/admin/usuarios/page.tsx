"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "motion/react";
import { toast } from "sonner";
import { axiosClient } from "@/api/config/axiosClient";
import { ConfirmacionModal } from "@/components/ui/ConfirmacionModal";
import { obtenerMensajeError } from "@/utils/helpers/error-messages";
import { formatearFecha } from "@/utils/formatters";

interface UsuarioAdmin {
  id: string;
  nombre: string;
  correo: string;
  estado: string;
  fechaRegistro: string;
  roles: string[];
}

type EstadoUsuario = "Activo" | "Suspendido" | "Bloqueado";

interface PeticionEstado {
  id: string;
  estado: EstadoUsuario;
  motivo?: string;
}

interface AccionEstadoPendiente {
  usuario: UsuarioAdmin;
  tipo: "Suspendido" | "Bloqueado";
}

const COLOR_ROL: Record<string, string> = {
  Admin: "bg-stone-900 text-white",
  Subastador: "bg-blue-100 text-blue-700",
  Comprador: "bg-green-100 text-green-700",
  Usuario: "bg-amber-100 text-amber-700",
};

export default function AdminUsuariosPage() {
  const queryClient = useQueryClient();
  const [busqueda, setBusqueda] = useState("");
  const [usuarioAEliminar, setUsuarioAEliminar] = useState<UsuarioAdmin | null>(
    null,
  );
  const [accionPendiente, setAccionPendiente] =
    useState<AccionEstadoPendiente | null>(null);
  const [motivo, setMotivo] = useState("");

  const { data, isPending } = useQuery({
    queryKey: ["admin", "usuarios"],
    queryFn: async () => {
      const { data } =
        await axiosClient.get<UsuarioAdmin[]>("/reportes/usuarios");
      return data;
    },
  });

  const eliminar = useMutation({
    mutationFn: (id: string) => axiosClient.delete(`/usuarios/${id}`),
    onSuccess: () => {
      toast.success("Usuario eliminado");
      void queryClient.invalidateQueries({ queryKey: ["admin", "usuarios"] });
    },
    onError: (e) => toast.error(obtenerMensajeError(e)),
  });

  const cambiarEstado = useMutation({
    mutationFn: (peticion: PeticionEstado) =>
      axiosClient.patch(
        `/usuarios/${peticion.id}/estado`,
        peticion.motivo
          ? { estado: peticion.estado, motivo: peticion.motivo }
          : { estado: peticion.estado },
      ),
    onSuccess: (_datos, peticion) => {
      if (peticion.estado === "Activo") {
        toast.success("Usuario reactivado");
      } else if (peticion.estado === "Bloqueado") {
        toast.success("Usuario baneado");
      } else {
        toast.success("Usuario suspendido");
      }
      void queryClient.invalidateQueries({ queryKey: ["admin", "usuarios"] });
    },
    onError: (e) => toast.error(obtenerMensajeError(e)),
  });

  const filtrados = (data ?? []).filter(
    (u) =>
      u.nombre.toLowerCase().includes(busqueda.toLowerCase()) ||
      u.correo.toLowerCase().includes(busqueda.toLowerCase()),
  );

  const cerrarModalAccion = () => {
    setAccionPendiente(null);
    setMotivo("");
  };

  const confirmarAccionEstado = () => {
    if (!accionPendiente || motivo.trim().length < 10) return;
    cambiarEstado.mutate(
      {
        id: accionPendiente.usuario.id,
        estado: accionPendiente.tipo,
        motivo: motivo.trim(),
      },
      { onSettled: cerrarModalAccion },
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <h1 className="text-3xl font-serif text-stone-900">Usuarios</h1>
        <input
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar por nombre o correo…"
          className="w-full sm:max-w-xs bg-stone-50 border border-stone-200 px-4 py-2.5 text-sm
                     focus:outline-none focus:border-stone-900 rounded-full"
        />
      </div>

      <div className="bg-white border border-stone-200 rounded-3xl shadow-sm divide-y divide-stone-100 overflow-x-auto">
        {isPending && <p className="p-6 text-stone-400">Cargando…</p>}

        {filtrados.map((u) => (
          <div
            key={u.id}
            className="p-4 flex flex-wrap items-center gap-x-6 gap-y-2"
          >
            <div className="min-w-0 flex-1">
              <p className="font-serif text-lg text-stone-900 truncate">
                {u.nombre}
              </p>
              <p className="text-xs font-mono text-stone-400 truncate">
                {u.correo} · desde {formatearFecha(u.fechaRegistro)}
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {u.roles.map((r) => (
                <span
                  key={r}
                  className={`text-[9px] font-mono uppercase tracking-widest px-2.5 py-1 rounded-full ${
                    COLOR_ROL[r] ?? "bg-stone-100 text-stone-500"
                  }`}
                >
                  {r}
                </span>
              ))}
            </div>

            <span
              className={`text-[10px] font-mono uppercase tracking-widest shrink-0 ${
                u.estado === "Activo"
                  ? "text-green-700"
                  : u.estado === "Bloqueado"
                    ? "text-red-700"
                    : "text-amber-600"
              }`}
            >
              {u.estado}
            </span>

            <div className="flex flex-wrap gap-2 shrink-0">
              {u.estado === "Activo" ? (
                <>
                  <button
                    onClick={() => {
                      setMotivo("");
                      setAccionPendiente({ usuario: u, tipo: "Suspendido" });
                    }}
                    disabled={cambiarEstado.isPending}
                    className="px-4 py-2 border border-stone-300 text-stone-700 font-mono
                               text-[9px] uppercase tracking-widest rounded-full
                               hover:border-amber-600 hover:text-amber-600 transition-colors
                               disabled:opacity-50"
                  >
                    Suspender
                  </button>
                  <button
                    onClick={() => {
                      setMotivo("");
                      setAccionPendiente({ usuario: u, tipo: "Bloqueado" });
                    }}
                    disabled={cambiarEstado.isPending}
                    className="px-4 py-2 border border-stone-300 text-stone-700 font-mono
                               text-[9px] uppercase tracking-widest rounded-full
                               hover:border-red-700 hover:text-red-700 transition-colors
                               disabled:opacity-50"
                  >
                    Banear
                  </button>
                  <button
                    onClick={() => setUsuarioAEliminar(u)}
                    disabled={eliminar.isPending}
                    className="px-4 py-2 border border-stone-300 text-stone-700 font-mono
                               text-[9px] uppercase tracking-widest rounded-full
                               hover:border-red-700 hover:text-red-700 transition-colors
                               disabled:opacity-50"
                  >
                    Eliminar
                  </button>
                </>
              ) : (
                <button
                  onClick={() =>
                    cambiarEstado.mutate({ id: u.id, estado: "Activo" })
                  }
                  disabled={cambiarEstado.isPending}
                  className="px-4 py-2 border border-stone-300 text-stone-700 font-mono
                             text-[9px] uppercase tracking-widest rounded-full
                             hover:border-emerald-700 hover:text-emerald-700 transition-colors
                             disabled:opacity-50"
                >
                  Reactivar
                </button>
              )}
            </div>
          </div>
        ))}

        {!isPending && filtrados.length === 0 && (
          <p className="p-6 text-stone-400">Sin resultados.</p>
        )}
      </div>

      <ConfirmacionModal
        abierto={usuarioAEliminar !== null}
        titulo="¿Eliminar usuario?"
        mensaje={`Se eliminará la cuenta de ${usuarioAEliminar?.nombre ?? ""} y perderá el acceso a la plataforma. El usuario quedará inactivo y sus datos se conservarán.`}
        confirmarTexto="Eliminar cuenta"
        cancelarTexto="Conservar"
        peligro
        cargando={eliminar.isPending}
        cargandoTexto="Eliminando…"
        onCancelar={() => setUsuarioAEliminar(null)}
        onConfirmar={() => {
          if (usuarioAEliminar) {
            eliminar.mutate(usuarioAEliminar.id, {
              onSettled: () => setUsuarioAEliminar(null),
            });
          }
        }}
      />

      <AnimatePresence>
        {accionPendiente && (
          <>
            <motion.div
              key="overlay-estado"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !cambiarEstado.isPending && cerrarModalAccion()}
              className="fixed inset-0 bg-stone-900/50 z-40"
            />
            <motion.div
              key="modal-estado"
              initial={{ opacity: 0, y: 24, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 24, scale: 0.98 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className="fixed inset-x-4 top-[22vh] sm:inset-x-0 sm:mx-auto max-w-sm
                         bg-white border border-stone-200 shadow-2xl z-50 p-8"
            >
              <h2 className="text-2xl font-serif font-light text-stone-900">
                {accionPendiente.tipo === "Bloqueado"
                  ? `¿Banear a ${accionPendiente.usuario.nombre}?`
                  : `¿Suspender a ${accionPendiente.usuario.nombre}?`}
              </h2>
              <p className="text-sm text-stone-500 font-light mt-2 leading-relaxed">
                {accionPendiente.tipo === "Bloqueado"
                  ? "La cuenta dejará de poder iniciar sesión hasta que un administrador la reactive."
                  : "La cuenta no podrá iniciar sesión mientras esté suspendida."}
              </p>
              <div className="mt-5">
                <label className="block text-[10px] font-mono uppercase tracking-widest text-stone-500 mb-1.5">
                  Motivo (mínimo 10 caracteres)
                </label>
                <textarea
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                  rows={3}
                  placeholder="Describe la razón que verá el usuario..."
                  className="w-full bg-stone-50 border border-stone-200 px-3 py-2 text-sm
                             text-stone-900 rounded-lg focus:outline-none
                             focus:border-stone-900 resize-none"
                  disabled={cambiarEstado.isPending}
                />
                {motivo.trim().length > 0 && motivo.trim().length < 10 ? (
                  <p className="text-[10px] font-mono text-red-700 mt-1">
                    Escribe al menos 10 caracteres.
                  </p>
                ) : null}
              </div>
              <div className="flex flex-col-reverse sm:flex-row gap-2 mt-6">
                <button
                  onClick={cerrarModalAccion}
                  disabled={cambiarEstado.isPending}
                  className="flex-1 py-3 border border-stone-300 text-stone-700 font-mono
                             text-[10px] uppercase tracking-widest rounded-full
                             hover:border-stone-900 hover:text-stone-900 transition-colors
                             disabled:opacity-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  onClick={confirmarAccionEstado}
                  disabled={
                    cambiarEstado.isPending || motivo.trim().length < 10
                  }
                  className={`flex-1 py-3 text-white font-mono
                              text-[10px] uppercase tracking-widest rounded-full
                              transition-colors disabled:opacity-60 cursor-pointer
                              ${
                                accionPendiente.tipo === "Bloqueado"
                                  ? "bg-red-700 hover:bg-red-800"
                                  : "bg-stone-900 hover:bg-stone-800"
                              }`}
                >
                  {cambiarEstado.isPending ? "Aplicando…" : "Confirmar"}
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
