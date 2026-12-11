import type { NextFunction, Request, Response } from 'express';
import { ErrorAplicacion } from '../middlewares/errores.js';

export interface ParametrosCatalogoProductos {
  readonly cooperativaId: string;
  readonly pagina: number;
}

export interface ParametrosBusquedaProductos {
  readonly textoBusqueda: string;
  readonly cooperativaId?: string;
  readonly soloConStock: boolean;
  readonly pagina: number;
}

const PATRON_UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PATRON_ENTERO_POSITIVO = /^[1-9]\d*$/;

/**
 * Verifica que un valor recibido por query sea un UUID válido y lo normaliza en minúsculas.
 */
function parsearUuid(valor: unknown): string | null {
  if (typeof valor !== 'string') {
    return null;
  }

  const limpio = valor.trim().toLowerCase();
  return PATRON_UUID.test(limpio) ? limpio : null;
}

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
 * Extrae y valida los parámetros query `cooperativaId` (UUID obligatorio) y `pagina` (entero >= 1, default 1).
 * Lanza ErrorAplicacion(400) si alguno incumple su formato.
 */
export function parsearQueryCatalogoProductos(
  query: Request['query'],
): ParametrosCatalogoProductos {
  const cooperativaId = parsearUuid(query['cooperativaId']);
  if (cooperativaId === null) {
    throw new ErrorAplicacion(
      'El parámetro cooperativaId es obligatorio y debe tener formato UUID válido.',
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

/**
 * Extrae y valida los parámetros query de `GET /productos/buscar`:
 * - `q`: texto opcional (máx. 100 caracteres)
 * - `cooperativaId`: UUID opcional para filtrar por cooperativa
 * - `soloConStock`: `'true' | 'false'` opcional (default `false`)
 * - `pagina`: entero positivo `>= 1` (default `1`)
 */
export function parsearQueryBusquedaProductos(
  query: Request['query'],
): ParametrosBusquedaProductos {
  const qRaw = query['q'];
  let textoBusqueda = '';
  if (qRaw !== undefined) {
    if (typeof qRaw !== 'string') {
      throw new ErrorAplicacion('El parámetro de búsqueda q debe ser texto.', 400);
    }
    textoBusqueda = qRaw.trim();
    if (textoBusqueda.length > 100) {
      throw new ErrorAplicacion(
        'El texto de búsqueda no puede superar los 100 caracteres.',
        400,
      );
    }
  }

  const coopRaw = query['cooperativaId'];
  let cooperativaId: string | undefined;
  if (coopRaw !== undefined && coopRaw !== '') {
    const uuidValidado = parsearUuid(coopRaw);
    if (uuidValidado === null) {
      throw new ErrorAplicacion(
        'El filtro cooperativaId debe tener formato UUID válido.',
        400,
      );
    }
    cooperativaId = uuidValidado;
  }

  const stockRaw = query['soloConStock'];
  let soloConStock = false;
  if (stockRaw !== undefined && stockRaw !== '') {
    if (stockRaw === 'true') {
      soloConStock = true;
    } else if (stockRaw === 'false') {
      soloConStock = false;
    } else {
      throw new ErrorAplicacion(
        'El parámetro soloConStock debe ser "true" o "false".',
        400,
      );
    }
  }

  const paginaRaw = query['pagina'];
  let pagina = 1;
  if (paginaRaw !== undefined) {
    const paginaValidada = parsearEnteroPositivo(paginaRaw);
    if (paginaValidada === null) {
      throw new ErrorAplicacion(
        'El parámetro pagina debe ser un entero positivo mayor o igual a 1.',
        400,
      );
    }
    pagina = paginaValidada;
  }

  return {
    textoBusqueda,
    ...(cooperativaId ? { cooperativaId } : {}),
    soloConStock,
    pagina,
  };
}

export function validarBusquedaProductos(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  try {
    parsearQueryBusquedaProductos(req.query);
    next();
  } catch (error: unknown) {
    next(error);
  }
}
