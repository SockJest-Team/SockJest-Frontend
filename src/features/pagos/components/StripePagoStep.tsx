"use client";

import { useMemo, useState } from "react";
import { loadStripe, type Stripe } from "@stripe/stripe-js";
import {
  Elements,
  PaymentElement,
  useElements,
  useStripe,
} from "@stripe/react-stripe-js";
import { toast } from "sonner";
import { pagoService, type IntentoStripe } from "@/api/services/pagoService";
import { obtenerMensajeError } from "@/utils/helpers/error-messages";
import { formatearMoneda } from "@/utils/formatters";

interface PropsStripePago {
  intento: IntentoStripe;
  idPago: string;
  onExito: (mensaje: string) => void;
}

const aparenciaTema = {
  theme: "stripe" as const,
  variables: {
    colorPrimary: "#14202E",
    colorBackground: "#fafaf9",
    colorText: "#1c1917",
    colorDanger: "#dc2626",
    fontFamily: "monospace, system-ui, sans-serif",
    borderRadius: "0px",
  },
};

function FormularioStripe({
  idPago,
  onExito,
}: Pick<PropsStripePago, "idPago" | "onExito">) {
  const stripe = useStripe();
  const elements = useElements();
  const [procesando, setProcesando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);

  async function pagar(e: React.FormEvent) {
    e.preventDefault();
    if (!stripe || !elements) return;

    setProcesando(true);
    setFallo(null);

    try {
      const { error, paymentIntent } = await stripe.confirmPayment({
        elements,
        redirect: "if_required",
      });

      if (error) {
        setFallo(error.message ?? "El pago no se pudo procesar.");
        return;
      }

      if (paymentIntent?.status === "succeeded") {
        const verificacion = await pagoService.verificarStripe(idPago);
        if (verificacion.pagado) {
          onExito(verificacion.mensaje ?? "¡Pago confirmado!");
        } else {
          setFallo(verificacion.mensaje);
        }
      } else {

        const verificacion = await pagoService.verificarStripe(idPago);
        if (verificacion.pagado) {
          onExito(verificacion.mensaje ?? "¡Pago confirmado!");
        } else {
          setFallo(verificacion.mensaje);
        }
      }
    } catch (err) {
      setFallo(obtenerMensajeError(err));
    } finally {
      setProcesando(false);
    }
  }

  return (
    <form onSubmit={pagar} className="space-y-5">
      <PaymentElement options={{ layout: "tabs" }} />

      {fallo && (
        <p className="text-xs text-red-700 bg-red-50 border-l-2 border-red-600 p-3 font-light leading-relaxed">
          {fallo}
        </p>
      )}

      <button
        type="submit"
        disabled={procesando || !stripe}
        className="w-full py-4 bg-stone-900 hover:bg-stone-800 disabled:opacity-60
                   text-white font-mono text-xs uppercase tracking-widest transition-colors"
      >
        {procesando ? (
          <span className="flex items-center justify-center gap-3">
            <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            Procesando pago…
          </span>
        ) : (
          "Pagar ahora"
        )}
      </button>
    </form>
  );
}

export function StripePagoStep({
  intento,
  idPago,
  onExito,
}: PropsStripePago) {
  const stripe = useMemo(
    () =>
      intento.publishableKey
        ? loadStripe(intento.publishableKey)
        : Promise.resolve<Stripe | null>(null),
    [intento.publishableKey],
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-mono uppercase tracking-[0.3em] text-stone-400">
          Pago con Stripe
        </span>
        <span
          className={`text-[9px] font-mono uppercase tracking-widest px-2 py-1 border ${
            intento.modo === "live"
              ? "bg-red-50 text-red-700 border-red-200"
              : "bg-stone-50 text-stone-500 border-stone-200"
          }`}
        >
          {intento.modo === "live" ? "Live" : "Seguro"}
        </span>
      </div>

      <p className="text-sm text-stone-600 font-light leading-relaxed">
        Acepta tarjetas y los métodos globales que Stripe habilita para tu
        cuenta. Monto:{" "}
        <b className="tabular-nums">{formatearMoneda(intento.monto)}</b>{" "}
        ({intento.moneda.toUpperCase()}).
      </p>

      <p className="text-[11px] font-mono text-stone-500 bg-stone-50 border border-stone-200 p-3 leading-relaxed">
        Transacción protegida por Stripe &middot; verificación 3-D Secure
        cuando tu banco lo requiera &middot; soporte de pagos LiveBid.
      </p>

      {intento.modo === "test" && (
        <p className="text-[11px] font-mono text-stone-400 border-l-2 border-stone-200 pl-3 leading-relaxed">
          Tarjetas de verificación interna:{" "}
          <b>4242 4242 4242 4242</b> aprueba &middot;{" "}
          <b>4000 0000 0000 9995</b> rechaza (fecha futura y CVV cualquiera).
        </p>
      )}

      <Elements
        stripe={stripe}
        options={{
          clientSecret: intento.clientSecret,
          appearance: aparenciaTema,
          locale: "es",
        }}
      >
        <FormularioStripe idPago={idPago} onExito={onExito} />
      </Elements>
    </div>
  );
}
