import type { NextFunction, Request, Response } from 'express';
import { ErrorAplicacion } from '../middlewares/errores.js';
import {
  esEstadoPedidoValido,
  type FiltrosListadoPedidos,
  type ItemSolicitudPedido,
} from '../services/pedidoService.js';
import { leerCuerpoObjeto, leerParametroObligatorio } from './comunValidator.js';

export function extraerItemsPedido(valor: unknown): readonly ItemSolicitudPedido[] {
  if (!Array.isArray(valor)) {
    throw new ErrorAplicacion('El campo items debe ser una lista.', 400);
  }

  return valor.map((item) => {
    const objetoItem = leerCuerpoObjeto(item);
    const productoId = typeof objetoItem['productoId'] === 'string' ? objetoItem['productoId'] : '';
    const cantidad =
      typeof objetoItem['cantidad'] === 'number' ? objetoItem['cantidad'] : Number.NaN;

    return { productoId, cantidad };
  });
}

export function extraerFiltrosListadoPedidos(query: Request['query']): FiltrosListadoPedidos {
  const estadoRaw = query['estado'];
  let estadoValidado: FiltrosListadoPedidos['estado'];
  if (estadoRaw !== undefined) {
    if (!esEstadoPedidoValido(estadoRaw)) {
      throw new ErrorAplicacion('Parámetro de filtro estado inválido.', 400);
    }
    estadoValidado = estadoRaw;
  }

  const cooperativaId =
    typeof query['cooperativaId'] === 'string' && query['cooperativaId'].trim()
      ? query['cooperativaId'].trim()
      : undefined;

  const pagina =
    typeof query['pagina'] === 'string' && query['pagina'].trim()
      ? Number(query['pagina'])
      : undefined;

  const limite =
    typeof query['limite'] === 'string' && query['limite'].trim()
      ? Number(query['limite'])
      : undefined;

  return {
    ...(estadoValidado ? { estado: estadoValidado } : {}),
    ...(cooperativaId ? { cooperativaId } : {}),
    ...(pagina !== undefined ? { pagina } : {}),
    ...(limite !== undefined ? { limite } : {}),
  };
}

export function validarCrearPedido(req: Request, _res: Response, next: NextFunction): void {
  try {
    const cuerpo = leerCuerpoObjeto(req.body);
    if (typeof cuerpo['cooperativaId'] !== 'string' || !cuerpo['cooperativaId'].trim()) {
      throw new ErrorAplicacion('La cooperativa es obligatoria.', 400);
    }
    extraerItemsPedido(cuerpo['items']);
    next();
  } catch (error: unknown) {
    next(error);
  }
}

export function validarCambioEstadoPedido(req: Request, _res: Response, next: NextFunction): void {
  try {
    leerParametroObligatorio(req.params['id'], 'El identificador del pedido es obligatorio.');
    const cuerpo = leerCuerpoObjeto(req.body);
    if (!esEstadoPedidoValido(cuerpo['estado'])) {
      throw new ErrorAplicacion('Estado de pedido inválido.', 400);
    }
    next();
  } catch (error: unknown) {
    next(error);
  }
}

export function validarFiltrosPedidos(req: Request, _res: Response, next: NextFunction): void {
  try {
    extraerFiltrosListadoPedidos(req.query);
    next();
  } catch (error: unknown) {
    next(error);
  }
}
