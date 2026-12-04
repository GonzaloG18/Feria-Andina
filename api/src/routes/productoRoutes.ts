import { Router, type NextFunction, type Request, type Response } from 'express';
import {
  requerirAutenticacion,
  requerirCooperativa,
  requerirRol,
  type RequestAutenticado,
} from '../middlewares/autenticacion.js';
import { ErrorAplicacion } from '../middlewares/errores.js';
import {
  crearProducto,
  listarProductosDisponibles,
  obtenerProductoPorId,
} from '../services/productoService.js';
import { leerCuerpoObjeto } from '../utils/validacion.js';

export const productoRouter = Router();

productoRouter.get('/', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const productos = await listarProductosDisponibles();
    res.json({ productos });
  } catch (error: unknown) {
    next(error);
  }
});

productoRouter.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const productoId = req.params['id'];
    if (!productoId) {
      throw new ErrorAplicacion('El identificador del producto es obligatorio.', 400);
    }

    const producto = await obtenerProductoPorId(productoId);
    res.json({ producto });
  } catch (error: unknown) {
    next(error);
  }
});

productoRouter.post(
  '/',
  requerirAutenticacion,
  requerirRol('cooperativa', 'administrador'),
  requerirCooperativa,
  async (req: RequestAutenticado, res: Response, next: NextFunction) => {
    try {
      const cuerpo = leerCuerpoObjeto(req.body);
      const cooperativaId = req.usuario?.cooperativaId;
      if (!cooperativaId) {
        throw new ErrorAplicacion('Cooperativa no autorizada.', 403);
      }

      const nombre = typeof cuerpo['nombre'] === 'string' ? cuerpo['nombre'] : '';
      const descripcion = typeof cuerpo['descripcion'] === 'string' ? cuerpo['descripcion'] : '';
      const precioUnitario =
        typeof cuerpo['precioUnitario'] === 'number' ? cuerpo['precioUnitario'] : Number.NaN;
      const stock = typeof cuerpo['stock'] === 'number' ? cuerpo['stock'] : Number.NaN;
      const unidad = typeof cuerpo['unidad'] === 'string' ? cuerpo['unidad'] : '';

      const producto = await crearProducto({
        cooperativaId,
        nombre,
        descripcion,
        precioUnitario,
        stock,
        unidad,
      });

      res.status(201).json({ producto });
    } catch (error: unknown) {
      next(error);
    }
  },
);
