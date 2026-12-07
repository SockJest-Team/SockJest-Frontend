import { axiosClient } from "../config/axiosClient";

export type MetodoPago = "tarjeta" | "pse" | "nequi";

export interface PagoResumen {
  idPago: string;
  idSubasta: string;
  tituloSubasta: string;
  monto: string;
  estado: "Pendiente" | "Pagado" | "Vencido";
  fechaLimite: string;
  fechaPago: string | null;
  referenciaPasarela: string | null;
  politicaEnvio: string;
  pasarela: "Simulada" | "Stripe";
  modoPasarela: "test" | "live" | null;
}

/** Configuración pública de pasarelas (GET /pagos/config). */
export interface ConfigPasarela {
  simulada: boolean;
  stripe: boolean;
  modo: "test" | "live" | null;
  publishableKey: string | null;
  moneda: string;
}

/** Intento de pago de Stripe (POST /pagos/:id/stripe/intento). */
export interface IntentoStripe {
  clientSecret: string;
  publishableKey: string | null;
  modo: "test" | "live";
  monto: string;
  moneda: string;
}

export type RespuestaVerificarStripe =
  | { pagado: true; mensaje?: string }
  | { pagado: false; estadoStripe: string; mensaje: string };

export interface PayloadProcesarPago {
  metodo: MetodoPago;
  numeroTarjeta?: string;
  cvv?: string;
  expiracion?: string;
  nombreTitular?: string;
  banco?: string;
  celular?: string;
  cuotas?: number;
}

export const pagoService = {
  getMisPagos: async (): Promise<PagoResumen[]> => {
    const { data } = await axiosClient.get<PagoResumen[]>("/pagos/mios");
    return data;
  },

  getById: async (id: string): Promise<PagoResumen> => {
    const { data } = await axiosClient.get<PagoResumen>(`/pagos/${id}`);
    return data;
  },

  procesar: async (
    idPago: string,
    payload: PayloadProcesarPago,
  ): Promise<PagoResumen & { metodo: string; mensaje: string }> => {
    const { data } = await axiosClient.post(
      `/pagos/${idPago}/procesar`,
      payload,
    );
    return data;
  },

  /** ¿Qué pasarelas hay activas y en qué modo está Stripe? */
  getConfig: async (): Promise<ConfigPasarela> => {
    const { data } = await axiosClient.get<ConfigPasarela>("/pagos/config");
    return data;
  },

  /** Crea (o reutiliza) el PaymentIntent de Stripe para este pago. */
  crearIntentoStripe: async (idPago: string): Promise<IntentoStripe> => {
    const { data } = await axiosClient.post<IntentoStripe>(
      `/pagos/${idPago}/stripe/intento`,
    );
    return data;
  },

  /** Verifica en el backend el estado real del pago en Stripe. */
  verificarStripe: async (
    idPago: string,
  ): Promise<RespuestaVerificarStripe> => {
    const { data } = await axiosClient.post<RespuestaVerificarStripe>(
      `/pagos/${idPago}/stripe/verificar`,
    );
    return data;
  },
};
