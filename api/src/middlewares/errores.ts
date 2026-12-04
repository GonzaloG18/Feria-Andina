import type { NextFunction, Request, Response } from 'express';

export class ErrorAplicacion extends Error {
  readonly codigoEstado: number;

  constructor(mensaje: string, codigoEstado = 500) {
    super(mensaje);
    this.name = 'ErrorAplicacion';
    this.codigoEstado = codigoEstado;
  }
}

/**
 * Middleware centralizado de errores que evita exponer stack traces o detalles internos.
 */
export function manejadorErrores(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (error instanceof ErrorAplicacion) {
    res.status(error.codigoEstado).json({ error: error.message });
    return;
  }

  const esProduccion = process.env['NODE_ENV'] === 'production';
  const mensajeLog = error instanceof Error ? error.message : 'Error desconocido';
  console.error('[api:error]', mensajeLog);

  res.status(500).json({
    error: esProduccion ? 'Error interno del servidor.' : mensajeLog,
  });
}
