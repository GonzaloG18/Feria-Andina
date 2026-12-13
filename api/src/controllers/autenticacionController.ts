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
import { verificarTokenAcceso } from '../utils/seguridad.js';
import { leerCuerpoObjeto } from '../validators/comunValidator.js';

function esRolValidoRegistro(valor: unknown): valor is RolUsuario {
  return valor === 'comprador' || valor === 'cooperativa' || valor === 'administrador';
}

function esSolicitudDeAdministrador(req: Request): boolean {
  const encabezado = req.headers.authorization;
  if (!encabezado || !encabezado.startsWith('Bearer ')) {
    return false;
  }
  const token = encabezado.slice('Bearer '.length).trim();
  if (!token) {
    return false;
  }
  const usuario = verificarTokenAcceso(token);
  return usuario?.rol === 'administrador';
}

export async function registrarUsuarioHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const cuerpo = leerCuerpoObjeto(req.body);
    const rolSolicitadoRaw = cuerpo['rol'];

    if (rolSolicitadoRaw !== undefined && !esRolValidoRegistro(rolSolicitadoRaw)) {
      throw new ErrorAplicacion('Rol de usuario inválido.', 400);
    }

    const rolFinal: RolUsuario = rolSolicitadoRaw ?? 'comprador';
    if (rolFinal !== 'comprador' && !esSolicitudDeAdministrador(req)) {
      throw new ErrorAplicacion(
        'Solo un administrador autenticado puede registrar cuentas de cooperativa o administración.',
        403,
      );
    }

    const cooperativaIdNormalizada =
      rolFinal === 'cooperativa' &&
      typeof cuerpo['cooperativaId'] === 'string' &&
      cuerpo['cooperativaId'].trim()
        ? cuerpo['cooperativaId'].trim()
        : null;

    const usuario = await registrarUsuario({
      correo: typeof cuerpo['correo'] === 'string' ? cuerpo['correo'] : '',
      nombre: typeof cuerpo['nombre'] === 'string' ? cuerpo['nombre'] : '',
      contrasena: typeof cuerpo['contrasena'] === 'string' ? cuerpo['contrasena'] : '',
      rol: rolFinal,
      cooperativaId: cooperativaIdNormalizada,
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
