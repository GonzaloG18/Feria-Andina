import { ErrorAplicacion } from '../middlewares/errores.js';

/**
 * Valida que el cuerpo de una petición HTTP sea un objeto plano y no un arreglo ni primitivo.
 */
export function leerCuerpoObjeto(cuerpo: unknown): Record<string, unknown> {
  if (typeof cuerpo !== 'object' || cuerpo === null || Array.isArray(cuerpo)) {
    throw new ErrorAplicacion('Cuerpo de solicitud inválido.', 400);
  }

  return cuerpo as Record<string, unknown>;
}
