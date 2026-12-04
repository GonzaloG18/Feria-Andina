import { Router, type NextFunction, type Request, type Response } from 'express';
import { autenticarUsuario, registrarUsuario } from '../services/autenticacionService.js';
import type { RolUsuario } from '../types/dominio.js';
import { leerCuerpoObjeto } from '../utils/validacion.js';

export const autenticacionRouter = Router();

function esRolRegistroPermitido(valor: unknown): valor is Extract<RolUsuario, 'comprador' | 'cooperativa'> {
  return valor === 'comprador' || valor === 'cooperativa';
}

autenticacionRouter.post('/registro', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const cuerpo = leerCuerpoObjeto(req.body);
    const correo = typeof cuerpo['correo'] === 'string' ? cuerpo['correo'] : '';
    const nombre = typeof cuerpo['nombre'] === 'string' ? cuerpo['nombre'] : '';
    const contrasena = typeof cuerpo['contrasena'] === 'string' ? cuerpo['contrasena'] : '';
    const rol = esRolRegistroPermitido(cuerpo['rol']) ? cuerpo['rol'] : 'comprador';
    const cooperativaId =
      typeof cuerpo['cooperativaId'] === 'string' ? cuerpo['cooperativaId'] : null;

    const usuario = await registrarUsuario({
      correo,
      nombre,
      contrasena,
      rol,
      cooperativaId,
    });

    res.status(201).json({ usuario });
  } catch (error: unknown) {
    next(error);
  }
});

autenticacionRouter.post('/login', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const cuerpo = leerCuerpoObjeto(req.body);
    const correo = typeof cuerpo['correo'] === 'string' ? cuerpo['correo'] : '';
    const contrasena = typeof cuerpo['contrasena'] === 'string' ? cuerpo['contrasena'] : '';

    const usuario = await autenticarUsuario({ correo, contrasena });
    res.json({ usuario });
  } catch (error: unknown) {
    next(error);
  }
});
