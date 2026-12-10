import type { NextFunction, Response } from 'express';
import type { RequestAutenticado } from '../middlewares/autenticacion.js';
import { ErrorAplicacion } from '../middlewares/errores.js';
import {
  cambiarEstadoPedido,
  crearPedido,
  esEstadoPedidoValido,
  listarPedidos,
  obtenerPedidoPorId,
  obtenerResumenVentasCooperativa,
} from '../services/pedidoService.js';
import { leerCuerpoObjeto, leerParametroObligatorio } from '../validators/comunValidator.js';
import {
  extraerFiltrosListadoPedidos,
  extraerItemsPedido,
} from '../validators/pedidoValidator.js';

export async function listarPedidosHandler(
  req: RequestAutenticado,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.usuario) {
      throw new ErrorAplicacion('No autorizado.', 401);
    }

    const filtros = extraerFiltrosListadoPedidos(req.query);
    const resultado = await listarPedidos(req.usuario, filtros);
    res.json(resultado);
  } catch (error: unknown) {
    next(error);
  }
}

export async function obtenerResumenVentasHandler(
  req: RequestAutenticado,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.usuario) {
      throw new ErrorAplicacion('No autorizado.', 401);
    }

    const coopExplicita =
      typeof req.query['cooperativaId'] === 'string' ? req.query['cooperativaId'] : undefined;
    const resumen = await obtenerResumenVentasCooperativa(req.usuario, coopExplicita);
    res.json({ resumen });
  } catch (error: unknown) {
    next(error);
  }
}

export async function obtenerPedidoPorIdHandler(
  req: RequestAutenticado,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.usuario) {
      throw new ErrorAplicacion('No autorizado.', 401);
    }

    const pedidoId = leerParametroObligatorio(
      req.params['id'],
      'El identificador del pedido es obligatorio.',
    );
    const pedido = await obtenerPedidoPorId(pedidoId, req.usuario);
    res.json({ pedido });
  } catch (error: unknown) {
    next(error);
  }
}

export async function crearPedidoHandler(
  req: RequestAutenticado,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.usuario) {
      throw new ErrorAplicacion('No autorizado.', 401);
    }

    const cuerpo = leerCuerpoObjeto(req.body);
    const cooperativaId =
      typeof cuerpo['cooperativaId'] === 'string' ? cuerpo['cooperativaId'] : '';
    const items = extraerItemsPedido(cuerpo['items']);

    const pedido = await crearPedido({
      compradorId: req.usuario.id,
      cooperativaId,
      items,
    });

    res.status(201).json({ pedido });
  } catch (error: unknown) {
    next(error);
  }
}

export async function cambiarEstadoPedidoHandler(
  req: RequestAutenticado,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.usuario) {
      throw new ErrorAplicacion('No autorizado.', 401);
    }

    const pedidoId = leerParametroObligatorio(
      req.params['id'],
      'El identificador del pedido es obligatorio.',
    );
    const cuerpo = leerCuerpoObjeto(req.body);
    const nuevoEstado = cuerpo['estado'];
    if (!esEstadoPedidoValido(nuevoEstado)) {
      throw new ErrorAplicacion('Estado de pedido inválido.', 400);
    }

    const pedido = await cambiarEstadoPedido(pedidoId, nuevoEstado, req.usuario);
    res.json({ pedido });
  } catch (error: unknown) {
    next(error);
  }
}
