import type { NextFunction, Request, Response } from 'express';
import type { RequestAutenticado } from '../middlewares/autenticacion.js';
import { ErrorAplicacion } from '../middlewares/errores.js';
import {
  actualizarProductoCooperativa,
  buscarProductosEnCooperativas,
  crearProducto,
  eliminarProductoCooperativa,
  listarProductosPorCooperativa,
  obtenerProductoPorId,
  type EntradaActualizarProducto,
} from '../services/productoService.js';
import { leerCuerpoObjeto, leerParametroObligatorio } from '../validators/comunValidator.js';
import {
  parsearQueryBusquedaProductos,
  parsearQueryCatalogoProductos,
} from '../validators/productoValidator.js';

/**
 * Controlador HTTP para `GET /productos?cooperativaId=<id>&pagina=<n>`.
 */
export async function listarProductosHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { cooperativaId, pagina } = parsearQueryCatalogoProductos(req.query);
    const resultado = await listarProductosPorCooperativa(cooperativaId, pagina);
    res.status(200).json(resultado);
  } catch (error: unknown) {
    next(error);
  }
}

/**
 * Controlador HTTP para `GET /productos/buscar?q=<texto>&cooperativaId=<uuid>&soloConStock=<bool>&pagina=<n>`.
 */
export async function buscarProductosHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const filtros = parsearQueryBusquedaProductos(req.query);
    const resultado = await buscarProductosEnCooperativas(filtros);
    res.status(200).json(resultado);
  } catch (error: unknown) {
    next(error);
  }
}

/**
 * Controlador HTTP para `GET /productos/:id`.
 */
export async function obtenerProductoPorIdHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const productoId = leerParametroObligatorio(
      req.params['id'],
      'El identificador del producto es obligatorio.',
    );
    const producto = await obtenerProductoPorId(productoId);
    res.json({ producto });
  } catch (error: unknown) {
    next(error);
  }
}

/**
 * Controlador HTTP para `POST /productos`.
 */
export async function crearProductoHandler(
  req: RequestAutenticado,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const cuerpo = leerCuerpoObjeto(req.body);
    const cooperativaId = req.usuario?.cooperativaId;
    if (!cooperativaId) {
      throw new ErrorAplicacion('Cooperativa no autorizada.', 403);
    }

    const precioRecibido =
      typeof cuerpo['precioUnitario'] === 'number'
        ? cuerpo['precioUnitario']
        : typeof cuerpo['precio'] === 'number'
          ? cuerpo['precio']
          : Number.NaN;

    const unidadRecibida =
      typeof cuerpo['unidad'] === 'string' && cuerpo['unidad'].trim()
        ? cuerpo['unidad'].trim()
        : 'unidad';

    const producto = await crearProducto({
      cooperativaId,
      nombre: typeof cuerpo['nombre'] === 'string' ? cuerpo['nombre'] : '',
      descripcion: typeof cuerpo['descripcion'] === 'string' ? cuerpo['descripcion'] : '',
      precioUnitario: precioRecibido,
      stock: typeof cuerpo['stock'] === 'number' ? cuerpo['stock'] : Number.NaN,
      unidad: unidadRecibida,
    });

    res.status(201).json({ producto });
  } catch (error: unknown) {
    next(error);
  }
}

/**
 * Controlador HTTP para `PATCH /productos/:id` (ajuste de stock o edición por la cooperativa dueña).
 */
export async function actualizarProductoHandler(
  req: RequestAutenticado,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.usuario) {
      throw new ErrorAplicacion('No autorizado.', 401);
    }

    const productoId = leerParametroObligatorio(
      req.params['id'],
      'El identificador del producto es obligatorio.',
    );
    const cuerpo = leerCuerpoObjeto(req.body);

    const cambios: EntradaActualizarProducto = {
      ...(typeof cuerpo['nombre'] === 'string' ? { nombre: cuerpo['nombre'] } : {}),
      ...(typeof cuerpo['descripcion'] === 'string' ? { descripcion: cuerpo['descripcion'] } : {}),
      ...(typeof cuerpo['precioUnitario'] === 'number'
        ? { precioUnitario: cuerpo['precioUnitario'] }
        : typeof cuerpo['precio'] === 'number'
          ? { precioUnitario: cuerpo['precio'] }
          : {}),
      ...(typeof cuerpo['stock'] === 'number' ? { stock: cuerpo['stock'] } : {}),
      ...(typeof cuerpo['ajusteStock'] === 'number' ? { ajusteStock: cuerpo['ajusteStock'] } : {}),
      ...(typeof cuerpo['unidad'] === 'string' ? { unidad: cuerpo['unidad'] } : {}),
    };

    const producto = await actualizarProductoCooperativa(productoId, req.usuario, cambios);
    res.json({ producto });
  } catch (error: unknown) {
    next(error);
  }
}

/**
 * Controlador HTTP para `DELETE /productos/:id` (baja lógica por la cooperativa dueña).
 */
export async function eliminarProductoHandler(
  req: RequestAutenticado,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.usuario) {
      throw new ErrorAplicacion('No autorizado.', 401);
    }

    const productoId = leerParametroObligatorio(
      req.params['id'],
      'El identificador del producto es obligatorio.',
    );

    await eliminarProductoCooperativa(productoId, req.usuario);
    res.status(200).json({ eliminado: true, id: productoId });
  } catch (error: unknown) {
    next(error);
  }
}
