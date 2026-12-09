import { axiosClient } from "../config/axiosClient";

export interface DatosUsuario {
  id: string;
  nombre: string;
  email: string;
  roles: string[];
  estado?: string;
  motivoEstado?: string | null;
  fechaEstado?: string | null;
}

export interface DetallesSuspension {
  estado?: string;
  motivo?: string | null;
  fechaEstado?: string | null;
}

export interface RespuestaMe {
  user: DatosUsuario;
  estado?: string;
  motivoEstado?: string | null;
  fechaEstado?: string | null;
}

export interface RespuestaLogin {
  userId: string;
  access_token: string;
  refresh_token: string;
}

export interface PayloadRegistro {
  nombre_completo: string;
  correo: string;
  contraseña: string;
  telefono: string;
  rol: "Comprador" | "Subastador" | "Usuario";
}

export const authService = {
  login: async (
    correo: string,
    contraseña: string,
  ): Promise<RespuestaLogin> => {
    const { data } = await axiosClient.post<RespuestaLogin>("/auth/login", {
      correo,
      contraseña,
    });
    return data;
  },

  register: async (payload: PayloadRegistro) => {
    const { data } = await axiosClient.post("/auth/register", payload);
    return data;
  },

  me: async (): Promise<RespuestaMe> => {
    const { data } = await axiosClient.get<RespuestaMe>("/auth/me");
    return data;
  },

  logout: async (): Promise<void> => {
    await axiosClient.post("/auth/logout");
  },
};
