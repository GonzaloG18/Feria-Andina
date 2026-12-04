import { createHmac, timingSafeEqual } from 'node:crypto';
import bcrypt from 'bcrypt';
import type { RolUsuario, UsuarioAutenticado } from '../types/dominio.js';

const FACTOR_COSTO_BCRYPT = 12;
const LONGITUD_MINIMA_CONTRASENA = 10;
const ROLES_VALIDOS: readonly RolUsuario[] = ['comprador', 'cooperativa', 'administrador'];
const DURACION_TOKEN_SEGUNDOS = 60 * 60 * 8; // 8 horas

/**
 * Genera el hash seguro de una contraseña en texto plano usando bcrypt asíncrono.
 */
export async function hashearContrasena(contrasenaPlana: string): Promise<string> {
  if (contrasenaPlana.length < LONGITUD_MINIMA_CONTRASENA) {
    throw new Error(`La contraseña debe tener al menos ${LONGITUD_MINIMA_CONTRASENA} caracteres.`);
  }

  return bcrypt.hash(contrasenaPlana, FACTOR_COSTO_BCRYPT);
}

/**
 * Verifica de forma segura una contraseña contra su hash almacenado.
 */
export async function verificarContrasena(
  contrasenaPlana: string,
  hashAlmacenado: string,
): Promise<boolean> {
  if (!contrasenaPlana || !hashAlmacenado) {
    return false;
  }

  return bcrypt.compare(contrasenaPlana, hashAlmacenado);
}

function obtenerSecretoJwt(): string {
  const secreto = process.env['JWT_SECRET']?.trim();
  if (secreto) {
    return secreto;
  }
  if (process.env['NODE_ENV'] === 'production') {
    throw new Error('JWT_SECRET debe estar configurado en producción.');
  }
  return 'feria-andina-dev-secret-local';
}

function esRolValido(valor: unknown): valor is RolUsuario {
  return typeof valor === 'string' && ROLES_VALIDOS.some((rol) => rol === valor);
}

/**
 * Genera un token JWT firmado con HMAC-SHA256 (HS256).
 */
export function firmarTokenAcceso(usuario: UsuarioAutenticado): string {
  const encabezado = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString(
    'base64url',
  );
  const ahora = Math.floor(Date.now() / 1000);
  const carga = Buffer.from(
    JSON.stringify({
      sub: usuario.id,
      rol: usuario.rol,
      cooperativaId: usuario.cooperativaId,
      iat: ahora,
      exp: ahora + DURACION_TOKEN_SEGUNDOS,
    }),
  ).toString('base64url');

  const contenido = `${encabezado}.${carga}`;
  const firma = createHmac('sha256', obtenerSecretoJwt()).update(contenido).digest('base64url');

  return `${contenido}.${firma}`;
}

/**
 * Verifica firma y expiración de un token JWT HS256.
 * Devuelve el UsuarioAutenticado si es válido, o null si falló la verificación.
 */
export function verificarTokenAcceso(token: string): UsuarioAutenticado | null {
  const partes = token.split('.');
  if (partes.length !== 3) {
    return null;
  }

  const [encabezadoB64, cargaB64, firmaB64] = partes;
  if (!encabezadoB64 || !cargaB64 || !firmaB64) {
    return null;
  }

  const contenido = `${encabezadoB64}.${cargaB64}`;
  const firmaEsperada = createHmac('sha256', obtenerSecretoJwt())
    .update(contenido)
    .digest('base64url');

  const bufRecibida = Buffer.from(firmaB64, 'utf8');
  const bufEsperada = Buffer.from(firmaEsperada, 'utf8');
  if (bufRecibida.length !== bufEsperada.length || !timingSafeEqual(bufRecibida, bufEsperada)) {
    return null;
  }

  try {
    const decodificado: unknown = JSON.parse(Buffer.from(cargaB64, 'base64url').toString('utf8'));
    if (typeof decodificado !== 'object' || decodificado === null || Array.isArray(decodificado)) {
      return null;
    }

    const registro = decodificado as Record<string, unknown>;
    const id = registro['sub'];
    const rol = registro['rol'];
    const cooperativaId = registro['cooperativaId'];
    const exp = registro['exp'];

    if (typeof id !== 'string' || id.length === 0) return null;
    if (!esRolValido(rol)) return null;
    if (cooperativaId !== null && typeof cooperativaId !== 'string') return null;
    if (typeof exp !== 'number' || exp <= Math.floor(Date.now() / 1000)) return null;

    return { id, rol, cooperativaId };
  } catch {
    return null;
  }
}