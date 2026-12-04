import type { NextFunction, Request, Response } from 'express';
import type { RequestAutenticado } from '../middlewares/autenticacion.js';
import {
  crearCooperativa,
  listarCooperativasActivas,
  obtenerCooperativaPorId,
} from '../services/cooperativaService.js';
import { leerCuerpoObjeto, leerParametroObligatorio } from '../validators/comunValidator.js';

export async function listarCooperativasHandler(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const cooperativas = await listarCooperativasActivas();
    res.json({ cooperativas });
  } catch (error: unknown) {
    next(error);
  }
}

export async function obtenerCooperativaPorIdHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const cooperativaId = leerParametroObligatorio(
      req.params['id'],
      'El identificador de la cooperativa es obligatorio.',
    );
    const cooperativa = await obtenerCooperativaPorId(cooperativaId);
    res.json({ cooperativa });
  } catch (error: unknown) {
    next(error);
  }
}

export async function crearCooperativaHandler(
  req: RequestAutenticado,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const cuerpo = leerCuerpoObjeto(req.body);
    const nombre = typeof cuerpo['nombre'] === 'string' ? cuerpo['nombre'] : '';
    const region = typeof cuerpo['region'] === 'string' ? cuerpo['region'] : '';

    const cooperativa = await crearCooperativa({ nombre, region });
    res.status(201).json({ cooperativa });
  } catch (error: unknown) {
    next(error);
  }
}
