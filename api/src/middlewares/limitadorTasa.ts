import type { NextFunction, Request, Response } from 'express';
import type { RequestAutenticado } from './autenticacion.js';

export interface OpcionesLimitadorTasa {
  readonly ventanaMs: number;
  readonly maximoPeticiones: number;
  readonly mensajeError?: string;
}

interface RegistroVentana {
  conteo: number;
  expiraEn: number;
}

const MAXIMO_CLAVES_MEMORIA = 5_000;

/**
 * Crea un middleware de limitación de peticiones (rate limiting) en memoria por IP/usuario
 * para proteger endpoints sensibles (login, registro y confirmación de compras).
 */
export function crearLimitadorTasa(opciones: OpcionesLimitadorTasa) {
  const registros = new Map<string, RegistroVentana>();
  const mensaje =
    opciones.mensajeError ??
    'Demasiadas solicitudes en poco tiempo. Por favor, aguarda unos segundos e intenta nuevamente.';

  return (req: Request, res: Response, next: NextFunction): void => {
    const reqAuth = req as RequestAutenticado;
    const identificadorUsuario = reqAuth.usuario?.id;
    const ipCliente = req.ip ?? req.socket.remoteAddress ?? 'local';
    const clave = identificadorUsuario ? `usr:${identificadorUsuario}` : `ip:${ipCliente}`;
    const ahora = Date.now();

    if (registros.size > MAXIMO_CLAVES_MEMORIA) {
      for (const [k, valor] of registros) {
        if (valor.expiraEn <= ahora) {
          registros.delete(k);
        }
      }
    }

    const actual = registros.get(clave);
    if (!actual || actual.expiraEn <= ahora) {
      registros.set(clave, {
        conteo: 1,
        expiraEn: ahora + opciones.ventanaMs,
      });
      next();
      return;
    }

    if (actual.conteo >= opciones.maximoPeticiones) {
      const segundosRestantes = Math.max(1, Math.ceil((actual.expiraEn - ahora) / 1000));
      res.setHeader('Retry-After', String(segundosRestantes));
      res.status(429).json({ error: mensaje });
      return;
    }

    actual.conteo += 1;
    next();
  };
}
