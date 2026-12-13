import type { Cooperativa } from '../types/dominio';
import { solicitarJson, type OpcionesSolicitud } from './httpCliente';

interface RespuestaCooperativas {
  readonly cooperativas: readonly Cooperativa[];
}

const URL_BASE_DEFECTO = '/api';

export async function listarCooperativas(
  urlBase: string = URL_BASE_DEFECTO,
  signal?: AbortSignal,
): Promise<readonly Cooperativa[]> {
  const opciones: OpcionesSolicitud = signal ? { signal } : {};
  const respuesta = await solicitarJson<RespuestaCooperativas>(
    `${urlBase}/cooperativas`,
    opciones,
  );
  return respuesta.cooperativas;
}
