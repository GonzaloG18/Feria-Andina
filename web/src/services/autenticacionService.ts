import type { CuentaDemoPublica, RolUsuario, UsuarioPublico } from '../types/dominio';
import { solicitarJson, type OpcionesSolicitud } from './httpCliente';

export interface RespuestaLogin {
  readonly usuario: UsuarioPublico;
  readonly token: string;
}

export interface SolicitudRegistroCuenta {
  readonly correo: string;
  readonly nombre: string;
  readonly contrasena: string;
  readonly rol: Extract<RolUsuario, 'comprador' | 'cooperativa'>;
  readonly cooperativaId: string | null;
}

interface RespuestaCuentasDemo {
  readonly cuentasDemo: readonly CuentaDemoPublica[];
}

interface RespuestaUsuario {
  readonly usuario: UsuarioPublico;
}

const URL_BASE_DEFECTO = '/api';

export async function listarCuentasDemo(
  urlBase: string = URL_BASE_DEFECTO,
  signal?: AbortSignal,
): Promise<readonly CuentaDemoPublica[]> {
  const opciones: OpcionesSolicitud = signal ? { signal } : {};
  const respuesta = await solicitarJson<RespuestaCuentasDemo>(
    `${urlBase}/autenticacion/cuentas-demo`,
    opciones,
  );
  return respuesta.cuentasDemo;
}

export async function iniciarSesion(
  correo: string,
  contrasena: string,
  urlBase: string = URL_BASE_DEFECTO,
): Promise<RespuestaLogin> {
  return solicitarJson<RespuestaLogin>(`${urlBase}/autenticacion/login`, {
    metodo: 'POST',
    cuerpo: { correo, contrasena },
  });
}

export async function iniciarSesionDemo(
  correo: string,
  urlBase: string = URL_BASE_DEFECTO,
): Promise<RespuestaLogin> {
  return solicitarJson<RespuestaLogin>(`${urlBase}/autenticacion/login-demo`, {
    metodo: 'POST',
    cuerpo: { correo },
  });
}

export async function registrarCuenta(
  solicitud: SolicitudRegistroCuenta,
  urlBase: string = URL_BASE_DEFECTO,
): Promise<UsuarioPublico> {
  const respuesta = await solicitarJson<RespuestaUsuario>(`${urlBase}/autenticacion/registro`, {
    metodo: 'POST',
    cuerpo: solicitud,
  });
  return respuesta.usuario;
}

export async function obtenerPerfilActual(
  tokenBearer: string,
  urlBase: string = URL_BASE_DEFECTO,
  signal?: AbortSignal,
): Promise<UsuarioPublico> {
  const opciones: OpcionesSolicitud = {
    tokenBearer,
    ...(signal ? { signal } : {}),
  };
  const respuesta = await solicitarJson<RespuestaUsuario>(
    `${urlBase}/autenticacion/perfil`,
    opciones,
  );
  return respuesta.usuario;
}
