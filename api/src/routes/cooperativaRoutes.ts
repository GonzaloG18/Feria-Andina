import { Router, type NextFunction, type Request, type Response } from 'express';
import {
  requerirAutenticacion,
  requerirRol,
  type RequestAutenticado,
} from '../middlewares/autenticacion.js';
import { ErrorAplicacion } from '../middlewares/errores.js';
import {
  crearCooperativa,
  listarCooperativasActivas,
  obtenerCooperativaPorId,
} from '../services/cooperativaService.js';
import { leerCuerpoObjeto } from '../utils/validacion.js';

export const cooperativaRouter = Router();

cooperativaRouter.get('/', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const cooperativas = await listarCooperativasActivas();
    res.json({ cooperativas });
  } catch (error: unknown) {
    next(error);
  }
});

cooperativaRouter.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const cooperativaId = req.params['id'];
    if (!cooperativaId) {
      throw new ErrorAplicacion('El identificador de la cooperativa es obligatorio.', 400);
    }

    const cooperativa = await obtenerCooperativaPorId(cooperativaId);
    res.json({ cooperativa });
  } catch (error: unknown) {
    next(error);
  }
});

cooperativaRouter.post(
  '/',
  requerirAutenticacion,
  requerirRol('administrador'),
  async (req: RequestAutenticado, res: Response, next: NextFunction) => {
    try {
      const cuerpo = leerCuerpoObjeto(req.body);
      const nombre = typeof cuerpo['nombre'] === 'string' ? cuerpo['nombre'] : '';
      const region = typeof cuerpo['region'] === 'string' ? cuerpo['region'] : '';

      const cooperativa = await crearCooperativa({ nombre, region });
      res.status(201).json({ cooperativa });
    } catch (error: unknown) {
      next(error);
    }
  },
);
