import type { NextFunction, Request, Response } from 'express';
import type { RequestAutenticado } from '../middlewares/autenticacion.js';
import { ErrorAplicacion } from '../middlewares/errores.js';
import {
  crearProducto,
  listarProductosDisponibles,
  obtenerProductoPorId,
} from '../services/productoService.js';
import { leerCuerpoObjeto, leerParametroObligatorio } from '../validators/comunValidator.js';

export async function listarProductosHandler(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const productos = await listarProductosDisponibles();
    res.json({ productos });
  } catch (error: unknown) {
    next(error);
  }
}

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
