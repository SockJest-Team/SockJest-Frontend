import { z } from "zod";
import type { AlcanceEnvio, TipoAlcanceEnvio, ZonaEnvio } from "../types";

/**
 * Alcance de envío de la subasta — tres modos:
 *
 *  - Internacional    : se puede recibir en cualquier país (sin más datos).
 *  - NacionalTodo     : solo en el país seleccionado, todo el territorio.
 *  - NacionalRegiones : solo en las regiones/ciudades agregadas a la lista.
 *
 * El usuario lo llena a su ritmo en el form; el refine exige coherencia:
 * país obligatorio en modos nacionales y ≥1 zona en NacionalRegiones.
 */
export const zonaEnvioSchema = z.object({
  tipo: z.enum(["Region", "Ciudad"]),
  codigo: z.string().min(2).max(30),
  nombre: z.string().min(2).max(160),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
});

export const alcanceEnvioSchema = z
  .object({
    alcance: z.enum(["Internacional", "NacionalTodo", "NacionalRegiones"]),
    pais: z.string().trim().min(2, "Selecciona el país de envío").max(100).optional(),
    zonas: z.array(zonaEnvioSchema).max(50).optional(),
  })
  .superRefine((a, ctx) => {
    if (a.alcance !== "Internacional" && !a.pais) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Selecciona el país al que se puede enviar",
        path: ["pais"],
      });
    }
    if (a.alcance === "NacionalRegiones" && (a.zonas?.length ?? 0) === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Agrega al menos una región o ciudad a la lista de envío",
        path: ["zonas"],
      });
    }
  });

export const crearSubastaSchema = z
  .object({
    titulo: z
      .string()
      .min(5, "El título debe tener al menos 5 caracteres")
      .max(150, "Máximo 150 caracteres"),
    descripcion: z.string().max(2000).optional(),
    politicaEnvio: z
      .string()
      .min(10, "Describe la política de envío (mínimo 10 caracteres)")
      .max(2000),
    precioBase: z.coerce.number().positive("El precio base debe ser mayor a 0"),
    incrementoMinimoPct: z.coerce.number().min(1).max(100).default(5),
    idCategoria: z.string().min(1, "Selecciona una categoría"),
    fechaInicio: z.string().min(1, "Define la fecha de inicio"),
    fechaFin: z.string().min(1, "Define la fecha de fin"),
    limiteUsuariosConcurrentes: z.coerce
      .number()
      .int()
      .min(2)
      .max(1000)
      .optional(),
    esPrivada: z.boolean().default(false),
    requiereReserva: z.boolean().default(false),
    alcanceEnvio: alcanceEnvioSchema.default({
      alcance: "NacionalTodo",
      zonas: [],
    }),
  })
  .refine((datos) => new Date(datos.fechaFin) > new Date(datos.fechaInicio), {
    message: "La fecha de fin debe ser posterior a la de inicio",
    path: ["fechaFin"],
  });

export type CrearSubastaForm = z.output<typeof crearSubastaSchema>;
export type CrearSubastaInput = z.input<typeof crearSubastaSchema>;

/**
 * Convierte el alcance del formulario al formato del payload:
 * limpia duplicados, redondea coordenadas y en modo Internacional
 * no envía país ni zonas. Acepta la forma "cruda" del formulario
 * (todo opcional) porque así lo entrega react-hook-form.
 */
export function normalizarAlcanceEnvio(a?: {
  alcance?: TipoAlcanceEnvio;
  pais?: string;
  zonas?: ZonaEnvio[];
}): AlcanceEnvio | undefined {
  if (!a?.alcance) return undefined;

  const pais = a.pais?.trim();
  const zonas: ZonaEnvio[] = [];
  const vistos = new Set<string>();
  for (const z of a.zonas ?? []) {
    const clave = `${z.tipo}:${z.codigo}`;
    if (vistos.has(clave)) continue; // sin duplicados
    vistos.add(clave);
    zonas.push({
      tipo: z.tipo,
      codigo: z.codigo,
      nombre: z.nombre,
      ...(z.lat !== undefined && { lat: Number(z.lat.toFixed(4)) }),
      ...(z.lng !== undefined && { lng: Number(z.lng.toFixed(4)) }),
    });
  }

  return {
    alcance: a.alcance,
    ...(a.alcance !== "Internacional" && pais ? { pais } : {}),
    ...(a.alcance === "NacionalRegiones" ? { zonas } : {}),
  };
}
