import type { NextFunction, Request, Response } from 'express';
import type { RolUsuario, UsuarioAutenticado } from '../types/dominio.js';

export interface RequestAutenticado extends Request {
  usuario?: UsuarioAutenticado;
}

/**
 * Verifica que la petición incluya credenciales válidas de autenticación.
 * Pendiente de enlazar con verificación de token/sesión firmada.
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

  // Punto de extensión para validar firma y expiración del token sin confiar en datos sin verificar.
  if (!req.usuario) {
    res.status(401).json({ error: 'Sesión no verificada.' });
    return;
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
