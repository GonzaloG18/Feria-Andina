import type { NextFunction, Request, Response } from 'express';
import { ErrorAplicacion } from '../middlewares/errores.js';

export interface ParametrosCatalogoProductos {
  readonly cooperativaId: number;
  readonly pagina: number;
}

const PATRON_ENTERO_POSITIVO = /^[1-9]\d*$/;

/**
 * Verifica que un valor recibido por query represente estrictamente un entero positivo (>= 1).
 */
function parsearEnteroPositivo(valor: unknown): number | null {
  if (typeof valor !== 'string') {
    return null;
  }

  const limpio = valor.trim();
  if (!PATRON_ENTERO_POSITIVO.test(limpio)) {
    return null;
  }

  const numero = Number(limpio);
  return Number.isSafeInteger(numero) && numero >= 1 ? numero : null;
}

/**
 * Extrae y valida los parámetros query `cooperativaId` (obligatorio) y `pagina` (opcional, default 1).
 * Lanza ErrorAplicacion(400) si alguno incumple el formato de entero positivo.
 */
export function parsearQueryCatalogoProductos(
  query: Request['query'],
): ParametrosCatalogoProductos {
  const cooperativaId = parsearEnteroPositivo(query['cooperativaId']);
  if (cooperativaId === null) {
    throw new ErrorAplicacion(
      'El parámetro cooperativaId es obligatorio y debe ser un entero positivo.',
      400,
    );
  }

  const paginaRaw = query['pagina'];
  if (paginaRaw === undefined) {
    return { cooperativaId, pagina: 1 };
  }

  const pagina = parsearEnteroPositivo(paginaRaw);
  if (pagina === null) {
    throw new ErrorAplicacion(
      'El parámetro pagina debe ser un entero positivo mayor o igual a 1.',
      400,
    );
  }

  return { cooperativaId, pagina };
}

/**
 * Middleware Express que valida los query params de `GET /productos` antes de llegar al controlador.
 */
export function validarConsultaProductos(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  try {
    parsearQueryCatalogoProductos(req.query);
    next();
  } catch (error: unknown) {
    next(error);
  }
}
