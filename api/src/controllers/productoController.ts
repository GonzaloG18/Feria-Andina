import type { NextFunction, Request, Response } from 'express';
import type { RequestAutenticado } from '../middlewares/autenticacion.js';
import { ErrorAplicacion } from '../middlewares/errores.js';
import {
  crearProducto,
  listarProductosPorCooperativa,
  obtenerProductoPorId,
} from '../services/productoService.js';
import { leerCuerpoObjeto, leerParametroObligatorio } from '../validators/comunValidator.js';
import { parsearQueryCatalogoProductos } from '../validators/productoValidator.js';

/**
 * Controlador HTTP para `GET /productos?cooperativaId=<id>&pagina=<n>`.
 * Extrae parámetros ya validados, delega la consulta paginada al servicio y responde 200 OK.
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

    const producto = await crearProducto({
      cooperativaId,
      nombre: typeof cuerpo['nombre'] === 'string' ? cuerpo['nombre'] : '',
      descripcion: typeof cuerpo['descripcion'] === 'string' ? cuerpo['descripcion'] : '',
      precioUnitario:
        typeof cuerpo['precioUnitario'] === 'number' ? cuerpo['precioUnitario'] : Number.NaN,
      stock: typeof cuerpo['stock'] === 'number' ? cuerpo['stock'] : Number.NaN,
      unidad: typeof cuerpo['unidad'] === 'string' ? cuerpo['unidad'] : '',
    });

    res.status(201).json({ producto });
  } catch (error: unknown) {
    next(error);
  }
}
