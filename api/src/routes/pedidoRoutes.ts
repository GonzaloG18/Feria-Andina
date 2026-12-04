import { Router, type NextFunction, type Response } from 'express';
import {
  requerirAutenticacion,
  requerirRol,
  type RequestAutenticado,
} from '../middlewares/autenticacion.js';
import { ErrorAplicacion } from '../middlewares/errores.js';
import {
  cambiarEstadoPedido,
  crearPedido,
  esEstadoPedidoValido,
  listarPedidos,
  obtenerPedidoPorId,
  type FiltrosListadoPedidos,
  type ItemSolicitudPedido,
} from '../services/pedidoService.js';
import { leerCuerpoObjeto } from '../utils/validacion.js';

export const pedidoRouter = Router();

function parsearItemsPedido(valor: unknown): readonly ItemSolicitudPedido[] {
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

function parsearFiltrosListado(query: RequestAutenticado['query']): FiltrosListadoPedidos {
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

pedidoRouter.use(requerirAutenticacion);

pedidoRouter.get('/', async (req: RequestAutenticado, res: Response, next: NextFunction) => {
  try {
    if (!req.usuario) {
      throw new ErrorAplicacion('No autorizado.', 401);
    }

    const filtros = parsearFiltrosListado(req.query);
    const resultado = await listarPedidos(req.usuario, filtros);
    res.json(resultado);
  } catch (error: unknown) {
    next(error);
  }
});

pedidoRouter.get('/:id', async (req: RequestAutenticado, res: Response, next: NextFunction) => {
  try {
    if (!req.usuario) {
      throw new ErrorAplicacion('No autorizado.', 401);
    }

    const pedidoId = req.params['id'];
    if (!pedidoId) {
      throw new ErrorAplicacion('El identificador del pedido es obligatorio.', 400);
    }

    const pedido = await obtenerPedidoPorId(pedidoId, req.usuario);
    res.json({ pedido });
  } catch (error: unknown) {
    next(error);
  }
});

pedidoRouter.post(
  '/',
  requerirRol('comprador', 'administrador'),
  async (req: RequestAutenticado, res: Response, next: NextFunction) => {
    try {
      if (!req.usuario) {
        throw new ErrorAplicacion('No autorizado.', 401);
      }

      const cuerpo = leerCuerpoObjeto(req.body);
      const cooperativaId =
        typeof cuerpo['cooperativaId'] === 'string' ? cuerpo['cooperativaId'] : '';
      const items = parsearItemsPedido(cuerpo['items']);

      const pedido = await crearPedido({
        compradorId: req.usuario.id,
        cooperativaId,
        items,
      });

      res.status(201).json({ pedido });
    } catch (error: unknown) {
      next(error);
    }
  },
);

pedidoRouter.patch(
  '/:id/estado',
  async (req: RequestAutenticado, res: Response, next: NextFunction) => {
    try {
      if (!req.usuario) {
        throw new ErrorAplicacion('No autorizado.', 401);
      }

      const pedidoId = req.params['id'];
      if (!pedidoId) {
        throw new ErrorAplicacion('El identificador del pedido es obligatorio.', 400);
      }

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
  },
);
