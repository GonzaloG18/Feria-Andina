import type { NextFunction, Request, Response } from 'express';
import {
  CLAVE_DEMO_FERIA_ANDINA,
  CUENTAS_DEMO_PUBLICAS,
} from '../config/inicializarDb.js';
import type { RequestAutenticado } from '../middlewares/autenticacion.js';
import { ErrorAplicacion } from '../middlewares/errores.js';
import {
  autenticarUsuario,
  obtenerPerfilUsuario,
  registrarUsuario,
} from '../services/autenticacionService.js';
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
        typeof cuerpo['cooperativaId'] === 'string' && cuerpo['cooperativaId'].trim()
          ? cuerpo['cooperativaId'].trim()
          : null,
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

export function listarCuentasDemoHandler(_req: Request, res: Response): void {
  if (process.env['NODE_ENV'] === 'production') {
    res.json({ cuentasDemo: [] });
    return;
  }
  res.json({ cuentasDemo: CUENTAS_DEMO_PUBLICAS });
}

export async function loginCuentaDemoHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (process.env['NODE_ENV'] === 'production') {
      throw new ErrorAplicacion('El acceso rápido de demostración está deshabilitado en producción.', 403);
    }

    const cuerpo = leerCuerpoObjeto(req.body);
    const correo =
      typeof cuerpo['correo'] === 'string' ? cuerpo['correo'].trim().toLowerCase() : '';
    const cuentaValida = CUENTAS_DEMO_PUBLICAS.find((cuenta) => cuenta.correo === correo);
    if (!cuentaValida) {
      throw new ErrorAplicacion('Cuenta de demostración no reconocida.', 404);
    }

    const resultado = await autenticarUsuario({
      correo: cuentaValida.correo,
      contrasena: CLAVE_DEMO_FERIA_ANDINA,
    });

    res.status(200).json(resultado);
  } catch (error: unknown) {
    next(error);
  }
}

export async function obtenerPerfilHandler(
  req: RequestAutenticado,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.usuario) {
      throw new ErrorAplicacion('No autorizado.', 401);
    }
    const usuario = await obtenerPerfilUsuario(req.usuario.id);
    res.json({ usuario });
  } catch (error: unknown) {
    next(error);
  }
}
