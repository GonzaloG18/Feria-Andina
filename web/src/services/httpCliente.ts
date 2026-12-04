export class ErrorHttp extends Error {
  readonly codigoEstado: number;

  constructor(mensaje: string, codigoEstado: number) {
    super(mensaje);
    this.name = 'ErrorHttp';
    this.codigoEstado = codigoEstado;
  }
}

export interface OpcionesSolicitud {
  readonly metodo?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  readonly cuerpo?: unknown;
  readonly tokenBearer?: string;
  readonly signal?: AbortSignal;
}

function extraerMensajeError(carga: unknown, codigoEstado: number): string {
  if (typeof carga === 'object' && carga !== null && !Array.isArray(carga)) {
    const registro = carga as Record<string, unknown>;
    if (typeof registro['error'] === 'string' && registro['error'].trim()) {
      return registro['error'];
    }
  }

  return `Error HTTP ${codigoEstado}`;
}

/**
 * Cliente HTTP tipado basado en fetch nativo (compatible con navegador y Node >= 22 en RSC).
 */
export async function solicitarJson<T>(
  url: string,
  opciones: OpcionesSolicitud = {},
): Promise<T> {
  const encabezados = new Headers({
    Accept: 'application/json',
  });

  if (opciones.cuerpo !== undefined) {
    encabezados.set('Content-Type', 'application/json');
  }
  if (opciones.tokenBearer) {
    encabezados.set('Authorization', `Bearer ${opciones.tokenBearer}`);
  }

  const configuracion: RequestInit = {
    method: opciones.metodo ?? 'GET',
    headers: encabezados,
  };

  if (opciones.cuerpo !== undefined) {
    configuracion.body = JSON.stringify(opciones.cuerpo);
  }
  if (opciones.signal) {
    configuracion.signal = opciones.signal;
  }

  const respuesta = await fetch(url, configuracion);
  const carga: unknown = await respuesta.json().catch(() => null);

  if (!respuesta.ok) {
    throw new ErrorHttp(extraerMensajeError(carga, respuesta.status), respuesta.status);
  }

  return carga as T;
}
