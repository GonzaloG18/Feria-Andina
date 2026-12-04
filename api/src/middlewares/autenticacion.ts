import type { NextFunction, Request, Response } from 'express';
import type { RolUsuario, UsuarioAutenticado } from '../types/dominio.js';
import { verificarTokenAcceso } from '../utils/seguridad.js';

export interface RequestAutenticado extends Request {
  usuario?: UsuarioAutenticado;
}

/**
 * Verifica que la petición incluya un token Bearer válido y carga req.usuario.
 */
export function requerirAutenticacion(
  req: RequestAutenticado,
  res: Response,
  next: NextFunction,
): void {
  const encabezadoAuth = req.headers.authorization;
  if (!encabezadoAuth || !encabezadoAuth.startsWith('Bearer ')) {
    res.status(401).json({ error: 'No autorizado.' });
    return;
  }

  const token = encabezadoAuth.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Token inválido.' });
    return;
  }

  if (!req.usuario) {
    const usuarioVerificado = verificarTokenAcceso(token);
    if (!usuarioVerificado) {
      res.status(401).json({ error: 'Sesión no verificada o token expirado.' });
      return;
    }
    req.usuario = usuarioVerificado;
  }

  next();
}

/**
 * Restringe el acceso según el rol del usuario autenticado.
 */
export function requerirRol(...rolesPermitidos: readonly RolUsuario[]) {
  return (req: RequestAutenticado, res: Response, next: NextFunction): void => {
    if (!req.usuario || !rolesPermitidos.includes(req.usuario.rol)) {
      res.status(403).json({ error: 'Permisos insuficientes.' });
      return;
    }

    next();
  };
}

/**
 * Verifica que el usuario pertenezca a una cooperativa activa cuando opera sobre sus recursos.
 */
export function requerirCooperativa(
  req: RequestAutenticado,
  res: Response,
  next: NextFunction,
): void {
  if (!req.usuario?.cooperativaId) {
    res.status(403).json({ error: 'El usuario no pertenece a una cooperativa autorizada.' });
    return;
  }

  next();
}