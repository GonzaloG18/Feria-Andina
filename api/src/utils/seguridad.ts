import bcrypt from 'bcrypt';

const FACTOR_COSTO_BCRYPT = 12;
const LONGITUD_MINIMA_CONTRASENA = 10;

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
