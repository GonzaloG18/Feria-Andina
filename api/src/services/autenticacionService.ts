import { consultar } from '../config/db.js';
import { ErrorAplicacion } from '../middlewares/errores.js';
import type { RolUsuario, Usuario, UsuarioAutenticado } from '../types/dominio.js';
import {
  firmarTokenAcceso,
  hashearContrasena,
  verificarContrasena,
} from '../utils/seguridad.js';

export interface EntradaRegistroUsuario {
  readonly correo: string;
  readonly nombre: string;
  readonly contrasena: string;
  readonly rol: RolUsuario;
  readonly cooperativaId: string | null;
}

export interface EntradaLogin {
  readonly correo: string;
  readonly contrasena: string;
}

export interface UsuarioPublico {
  readonly id: string;
  readonly correo: string;
  readonly nombre: string;
  readonly rol: RolUsuario;
  readonly cooperativaId: string | null;
}

export interface ResultadoLogin {
  readonly usuario: UsuarioAutenticado;
  readonly token: string;
}

function normalizarCorreo(correo: string): string {
  return correo.trim().toLowerCase();
}

function mapearUsuarioPublico(usuario: Omit<Usuario, 'hashContrasena'>): UsuarioPublico {
  return {
    id: usuario.id,
    correo: usuario.correo,
    nombre: usuario.nombre,
    rol: usuario.rol,
    cooperativaId: usuario.cooperativaId,
  };
}

/**
 * Registra un nuevo usuario almacenando únicamente el hash bcrypt de su contraseña.
 */
export async function registrarUsuario(entrada: EntradaRegistroUsuario): Promise<UsuarioPublico> {
  const correo = normalizarCorreo(entrada.correo);
  if (!correo || !correo.includes('@')) {
    throw new ErrorAplicacion('Correo electrónico inválido.', 400);
  }
  if (!entrada.nombre.trim()) {
    throw new ErrorAplicacion('El nombre es obligatorio.', 400);
  }
  if (entrada.rol === 'cooperativa' && !entrada.cooperativaId) {
    throw new ErrorAplicacion('Un usuario de cooperativa requiere cooperativaId.', 400);
  }

  const existente = await consultar<{ id: string }>(
    'SELECT id FROM usuarios WHERE correo = $1',
    [correo],
  );
  if (existente.rows[0]) {
    throw new ErrorAplicacion('El correo ya se encuentra registrado.', 409);
  }

  let hashContrasena: string;
  try {
    hashContrasena = await hashearContrasena(entrada.contrasena);
  } catch (error: unknown) {
    const mensaje = error instanceof Error ? error.message : 'Contraseña inválida.';
    throw new ErrorAplicacion(mensaje, 400);
  }

  const resultado = await consultar<Omit<Usuario, 'hashContrasena'>>(
    `INSERT INTO usuarios (correo, nombre, rol, cooperativa_id, hash_contrasena)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, correo, nombre, rol, cooperativa_id AS "cooperativaId"`,
    [correo, entrada.nombre.trim(), entrada.rol, entrada.cooperativaId, hashContrasena],
  );

  const usuarioCreado = resultado.rows[0];
  if (!usuarioCreado) {
    throw new ErrorAplicacion('No se pudo registrar el usuario.', 500);
  }

  return mapearUsuarioPublico(usuarioCreado);
}

/**
 * Verifica credenciales con bcrypt y devuelve la identidad autenticada junto al token JWT.
 */
export async function autenticarUsuario(entrada: EntradaLogin): Promise<ResultadoLogin> {
  const correo = normalizarCorreo(entrada.correo);
  if (!correo || !entrada.contrasena) {
    throw new ErrorAplicacion('Credenciales inválidas.', 401);
  }

  const resultado = await consultar<Usuario>(
    `SELECT id, correo, nombre, rol, cooperativa_id AS "cooperativaId",
            hash_contrasena AS "hashContrasena"
     FROM usuarios
     WHERE correo = $1`,
    [correo],
  );

  const usuario = resultado.rows[0];
  if (!usuario) {
    throw new ErrorAplicacion('Credenciales inválidas.', 401);
  }

  const esValida = await verificarContrasena(entrada.contrasena, usuario.hashContrasena);
  if (!esValida) {
    throw new ErrorAplicacion('Credenciales inválidas.', 401);
  }

  const usuarioAutenticado: UsuarioAutenticado = {
    id: usuario.id,
    rol: usuario.rol,
    cooperativaId: usuario.cooperativaId,
  };

  const token = firmarTokenAcceso(usuarioAutenticado);

  return {
    usuario: usuarioAutenticado,
    token,
  };
}