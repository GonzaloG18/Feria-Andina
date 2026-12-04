import type { NextFunction, Request, Response } from 'express';
import { autenticarUsuario, registrarUsuario } from '../services/autenticacionService.js';
import type { RolUsuario } from '../types/dominio.js';
import { leerCuerpoObjeto } from '../validators/comunValidator.js';

function esRolRegistroPermitido(
  valor: unknown,
): valor is Extract<RolUsuario, 'comprador' | 'cooperativa'> {
  return valor === 'comprador' || valor === 'cooperativa';
}

export async function registrarUsuarioHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const cuerpo = leerCuerpoObjeto(req.body);
    const usuario = await registrarUsuario({
      correo: typeof cuerpo['correo'] === 'string' ? cuerpo['correo'] : '',
      nombre: typeof cuerpo['nombre'] === 'string' ? cuerpo['nombre'] : '',
      contrasena: typeof cuerpo['contrasena'] === 'string' ? cuerpo['contrasena'] : '',
      rol: esRolRegistroPermitido(cuerpo['rol']) ? cuerpo['rol'] : 'comprador',
      cooperativaId:
        typeof cuerpo['cooperativaId'] === 'string' ? cuerpo['cooperativaId'] : null,
    });

    res.status(201).json({ usuario });
  } catch (error: unknown) {
    next(error);
  }
}

export async function loginUsuarioHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const cuerpo = leerCuerpoObjeto(req.body);
    const resultado = await autenticarUsuario({
      correo: typeof cuerpo['correo'] === 'string' ? cuerpo['correo'] : '',
      contrasena: typeof cuerpo['contrasena'] === 'string' ? cuerpo['contrasena'] : '',
    });

    res.status(200).json(resultado);
  } catch (error: unknown) {
    next(error);
  }
}