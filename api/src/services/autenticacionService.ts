import { randomUUID } from 'node:crypto';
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
  readonly usuario: UsuarioPublico;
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
    cooperativaId: usuario.cooperativaId ?? null,
  };
}

/**
 * Registra un nuevo usuario almacenando únicamente el hash bcrypt de su contraseña.
 */
export async function registrarUsuario(entrada: EntradaRegistroUsuario): Promise<UsuarioPublico> {
  const correo = normalizarCorreo(entrada.correo);
  if (!correo || !correo.includes('@') || correo.length > 150) {
    throw new ErrorAplicacion('Correo electrónico inválido.', 400);
  }
  const nombreLimpio = entrada.nombre.trim();
  if (!nombreLimpio || nombreLimpio.length > 150) {
    throw new ErrorAplicacion('El nombre es obligatorio.', 400);
  }
  const cooperativaIdEfectiva =
    entrada.rol === 'cooperativa' && entrada.cooperativaId ? entrada.cooperativaId.trim() : null;

  if (entrada.rol === 'cooperativa' && !cooperativaIdEfectiva) {
    throw new ErrorAplicacion('Un usuario de cooperativa requiere cooperativaId.', 400);
  }

  const existente = await consultar<{ id: string }>(
    'SELECT id FROM usuarios WHERE correo = ?',
    [correo],
  );
  if (existente.rows[0]) {
    throw new ErrorAplicacion('El correo ya se encuentra registrado.', 409);
  }

  if (cooperativaIdEfectiva) {
    const coop = await consultar<{ id: string; activa: boolean | number }>(
      'SELECT id, activa FROM cooperativas WHERE id = ?',
      [cooperativaIdEfectiva],
    );
    if (!coop.rows[0] || !coop.rows[0].activa) {
      throw new ErrorAplicacion('La cooperativa seleccionada no existe o no está activa.', 404);
    }
  }

  let hashContrasena: string;
  try {
    hashContrasena = await hashearContrasena(entrada.contrasena);
  } catch (error: unknown) {
    const mensaje = error instanceof Error ? error.message : 'Contraseña inválida.';
    throw new ErrorAplicacion(mensaje, 400);
  }

  const nuevoId = randomUUID();
  await consultar(
    `INSERT INTO usuarios (id, correo, nombre, rol, cooperativa_id, hash_contrasena)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      nuevoId,
      correo,
      nombreLimpio,
      entrada.rol,
      cooperativaIdEfectiva,
      hashContrasena,
    ],
  );

  const consultaCreado = await consultar<Omit<Usuario, 'hashContrasena'>>(
    `SELECT id, correo, nombre, rol, cooperativa_id AS "cooperativaId"
     FROM usuarios
     WHERE id = ?`,
    [nuevoId],
  );

  const usuarioCreado = consultaCreado.rows[0];
  if (!usuarioCreado) {
    throw new ErrorAplicacion('No se pudo registrar el usuario.', 500);
  }

  return mapearUsuarioPublico(usuarioCreado);
}

/**
 * Verifica credenciales con bcrypt y devuelve el perfil público autenticado junto al token JWT HS256.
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
     WHERE correo = ?`,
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

  const identidadJwt: UsuarioAutenticado = {
    id: usuario.id,
    rol: usuario.rol,
    cooperativaId: usuario.cooperativaId ?? null,
  };

  const token = firmarTokenAcceso(identidadJwt);

  return {
    usuario: mapearUsuarioPublico(usuario),
    token,
  };
}

/**
 * Obtiene los datos públicos del usuario autenticado actual.
 */
export async function obtenerPerfilUsuario(usuarioId: string): Promise<UsuarioPublico> {
  const resultado = await consultar<Omit<Usuario, 'hashContrasena'>>(
    `SELECT id, correo, nombre, rol, cooperativa_id AS "cooperativaId"
     FROM usuarios
     WHERE id = ?`,
    [usuarioId],
  );

  const usuario = resultado.rows[0];
  if (!usuario) {
    throw new ErrorAplicacion('Usuario no encontrado.', 404);
  }

  return mapearUsuarioPublico(usuario);
}
