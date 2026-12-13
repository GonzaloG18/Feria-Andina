import { mkdirSync } from 'node:fs';
import { createConnection as crearConexionTcp } from 'node:net';
import { resolve } from 'node:path';
import { PGlite, types as pgliteTypes } from '@electric-sql/pglite';
import mysql, { type Pool as MySqlPool, type PoolOptions, type ResultSetHeader } from 'mysql2/promise';

export interface ResultadoConsulta<T extends object = Record<string, unknown>> {
  readonly rows: T[];
  readonly rowCount: number;
}

/**
 * Cliente mínimo expuesto dentro de una transacción: solo permite consultas SQL parametrizadas con `?`.
 */
export interface ClienteTransaccion {
  query<T extends object = Record<string, unknown>>(
    textoSql: string,
    parametros?: readonly unknown[],
  ): Promise<ResultadoConsulta<T>>;
}

export interface ClientePoolTransaccional extends ClienteTransaccion {
  release(err?: boolean | Error): void;
}

export type MotorSqlActivo = 'mysql' | 'sql-local-persistente';

/**
 * Convierte marcadores posicionales `?` de MySQL a `$1, $2, ...` respetando literales entre comillas simples.
 * Se utiliza únicamente cuando el respaldo SQL embebido local está activo por ausencia de servidor MySQL en 3306.
 */
export function convertirPlaceholdersMysqlAPosicionales(textoSql: string): string {
  let indice = 0;
  let dentroComillaSimple = false;
  let resultado = '';

  for (let i = 0; i < textoSql.length; i += 1) {
    const caracter = textoSql[i] ?? '';
    if (caracter === "'") {
      dentroComillaSimple = !dentroComillaSimple;
      resultado += caracter;
    } else if (caracter === '?' && !dentroComillaSimple) {
      indice += 1;
      resultado += `$${indice}`;
    } else {
      resultado += caracter;
    }
  }

  return resultado;
}

function obtenerUrlMysqlConfigurada(): string | undefined {
  const urlMysql = process.env['MYSQL_URL']?.trim();
  if (urlMysql) {
    return urlMysql;
  }
  const urlGeneral = process.env['DATABASE_URL']?.trim();
  if (urlGeneral && urlGeneral.startsWith('mysql://')) {
    return urlGeneral;
  }
  return undefined;
}

function hayVariablesMysqlExplicitas(): boolean {
  return Boolean(
    obtenerUrlMysqlConfigurada() ||
      process.env['MYSQL_HOST']?.trim() ||
      process.env['DB_HOST']?.trim() ||
      process.env['MYSQL_DATABASE']?.trim() ||
      process.env['DB_NAME']?.trim(),
  );
}

function probarPuertoTcpAbierto(host: string, puerto: number, timeoutMs = 450): Promise<boolean> {
  return new Promise<boolean>((resolver) => {
    const socket = crearConexionTcp({ host, port: puerto });
    let finalizado = false;

    const concluir = (abierto: boolean): void => {
      if (finalizado) return;
      finalizado = true;
      socket.destroy();
      resolver(abierto);
    };

    socket.setTimeout(timeoutMs);
    socket.once('connect', () => concluir(true));
    socket.once('timeout', () => concluir(false));
    socket.once('error', () => concluir(false));
  });
}

function construirPoolMysql(): MySqlPool {
  const urlConexion = obtenerUrlMysqlConfigurada();
  const host = process.env['MYSQL_HOST']?.trim() ?? process.env['DB_HOST']?.trim() ?? '127.0.0.1';
  const puertoRaw = Number(process.env['MYSQL_PORT'] ?? process.env['DB_PORT'] ?? '3306');
  const port = Number.isInteger(puertoRaw) && puertoRaw > 0 ? puertoRaw : 3306;
  const user = process.env['MYSQL_USER']?.trim() ?? process.env['DB_USER']?.trim() ?? 'root';
  const password = process.env['MYSQL_PASSWORD'] ?? process.env['DB_PASSWORD'] ?? '';
  const database =
    process.env['MYSQL_DATABASE']?.trim() ?? process.env['DB_NAME']?.trim() ?? 'feria_andina';

  const opcionesBase: PoolOptions = urlConexion
    ? {
        uri: urlConexion,
        waitForConnections: true,
        connectionLimit: 10,
        decimalNumbers: true,
        timezone: 'Z',
      }
    : {
        host,
        port,
        user,
        password,
        database,
        waitForConnections: true,
        connectionLimit: 10,
        decimalNumbers: true,
        timezone: 'Z',
      };

  return mysql.createPool(opcionesBase);
}

async function ejecutarConsultaEnConexionMysql<T extends object>(
  ejecutor: {
    query: (sql: string, values?: unknown[]) => Promise<[unknown, unknown]>;
  },
  textoSql: string,
  parametros: readonly unknown[] = [],
): Promise<ResultadoConsulta<T>> {
  const [filasOCabecera] = await ejecutor.query(textoSql, [...parametros]);

  if (Array.isArray(filasOCabecera)) {
    const filas = filasOCabecera as T[];
    return {
      rows: filas,
      rowCount: filas.length,
    };
  }

  const cabecera = filasOCabecera as Partial<ResultSetHeader> | null;
  const afectadas = typeof cabecera?.affectedRows === 'number' ? cabecera.affectedRows : 0;
  return {
    rows: [],
    rowCount: afectadas,
  };
}

let poolMysqlActivo: MySqlPool | null = null;
let motorLocalRespaldo: PGlite | null = null;
let modoDetectado: MotorSqlActivo | null = null;
let promesaInicializacionMotor: Promise<MotorSqlActivo> | null = null;
let colaMutexLocal: Promise<void> = Promise.resolve();

function adquirirTurnoLocal(): Promise<() => void> {
  let liberarTurno!: () => void;
  const siguiente = new Promise<void>((resolve) => {
    liberarTurno = resolve;
  });
  const previo = colaMutexLocal;
  colaMutexLocal = colaMutexLocal.then(() => siguiente);
  return previo.then(() => liberarTurno);
}

async function inicializarMotorLocalPersistente(): Promise<PGlite> {
  if (motorLocalRespaldo) {
    return motorLocalRespaldo;
  }

  const usarMemoria =
    process.env['NODE_ENV'] === 'test' || process.env['SQL_EN_MEMORIA'] === '1';

  if (usarMemoria) {
    motorLocalRespaldo = await PGlite.create({
      parsers: {
        [pgliteTypes.NUMERIC]: (valor: string) => Math.round(Number.parseFloat(valor) * 100) / 100,
      },
    });
    return motorLocalRespaldo;
  }

  const rutaDatos = resolve(process.cwd(), 'data', 'feria-andina-sql');
  mkdirSync(rutaDatos, { recursive: true });
  motorLocalRespaldo = await PGlite.create(rutaDatos, {
    parsers: {
      [pgliteTypes.NUMERIC]: (valor: string) => Math.round(Number.parseFloat(valor) * 100) / 100,
    },
  });
  return motorLocalRespaldo;
}

/**
 * Resuelve el motor SQL activo priorizando MySQL (`mysql2/promise`).
 * Si el entorno de desarrollo local no tiene un servidor MySQL corriendo en el puerto 3306,
 * habilita automáticamente el motor SQL persistente en `api/data/` para que la API funcione sin fricción.
 */
export async function resolverMotorSql(): Promise<MotorSqlActivo> {
  if (modoDetectado) {
    return modoDetectado;
  }
  if (promesaInicializacionMotor) {
    return promesaInicializacionMotor;
  }

  promesaInicializacionMotor = (async (): Promise<MotorSqlActivo> => {
    const forzarLocal =
      process.env['FORZAR_SQL_LOCAL'] === '1' ||
      (process.env['NODE_ENV'] === 'test' && !hayVariablesMysqlExplicitas());

    if (!forzarLocal) {
      const host =
        process.env['MYSQL_HOST']?.trim() ?? process.env['DB_HOST']?.trim() ?? '127.0.0.1';
      const puertoRaw = Number(process.env['MYSQL_PORT'] ?? process.env['DB_PORT'] ?? '3306');
      const puerto = Number.isInteger(puertoRaw) && puertoRaw > 0 ? puertoRaw : 3306;

      const intentarMysql =
        hayVariablesMysqlExplicitas() || (await probarPuertoTcpAbierto(host, puerto));

      if (intentarMysql) {
        const candidatoPool = construirPoolMysql();
        try {
          const conexionPrueba = await candidatoPool.getConnection();
          await conexionPrueba.query(
            "SET SESSION sql_mode = CONCAT_WS(',', @@SESSION.sql_mode, 'ANSI_QUOTES')",
          );
          conexionPrueba.release();
          poolMysqlActivo = candidatoPool;
          modoDetectado = 'mysql';
          return 'mysql';
        } catch (errorMysql: unknown) {
          await candidatoPool.end().catch(() => undefined);
          if (hayVariablesMysqlExplicitas() && process.env['PERMITIR_RESPALDO_SQL'] !== '1') {
            throw errorMysql;
          }
        }
      }
    }

    await inicializarMotorLocalPersistente();
    modoDetectado = 'sql-local-persistente';
    if (process.env['NODE_ENV'] !== 'test') {
      console.info(
        '[db] Servidor MySQL en 3306 no detectado: usando almacenamiento SQL persistente local (api/data/) compatible con consultas MySQL (?). Configura MYSQL_URL o inicia MySQL en 3306 para conectar vía mysql2.',
      );
    }
    return 'sql-local-persistente';
  })();

  try {
    return await promesaInicializacionMotor;
  } finally {
    promesaInicializacionMotor = null;
  }
}

export function obtenerModoMotorActual(): MotorSqlActivo | null {
  return modoDetectado;
}

async function consultarLocal<T extends object>(
  motor: PGlite,
  textoSql: string,
  parametros: readonly unknown[] = [],
): Promise<ResultadoConsulta<T>> {
  const sqlTraducido = convertirPlaceholdersMysqlAPosicionales(textoSql);
  const respuesta = await motor.query<T>(sqlTraducido, [...parametros]);
  return {
    rows: respuesta.rows,
    rowCount: respuesta.affectedRows ?? respuesta.rows.length,
  };
}

/**
 * Ejecuta una consulta SQL parametrizada con `?` (estándar MySQL `mysql2`) previniendo inyección SQL.
 */
export async function consultar<T extends object = Record<string, unknown>>(
  textoSql: string,
  parametros: readonly unknown[] = [],
): Promise<ResultadoConsulta<T>> {
  const modo = await resolverMotorSql();

  if (modo === 'mysql' && poolMysqlActivo) {
    const conexion = await poolMysqlActivo.getConnection();
    try {
      await conexion.query(
        "SET SESSION sql_mode = CONCAT_WS(',', @@SESSION.sql_mode, 'ANSI_QUOTES')",
      );
      return await ejecutarConsultaEnConexionMysql<T>(conexion, textoSql, parametros);
    } finally {
      conexion.release();
    }
  }

  const motor = await inicializarMotorLocalPersistente();
  const liberar = await adquirirTurnoLocal();
  try {
    return await consultarLocal<T>(motor, textoSql, parametros);
  } finally {
    liberar();
  }
}

async function obtenerClientePorDefecto(): Promise<ClientePoolTransaccional> {
  const modo = await resolverMotorSql();

  if (modo === 'mysql' && poolMysqlActivo) {
    const conexion = await poolMysqlActivo.getConnection();
    await conexion.query(
      "SET SESSION sql_mode = CONCAT_WS(',', @@SESSION.sql_mode, 'ANSI_QUOTES')",
    );

    return {
      query: <T extends object = Record<string, unknown>>(
        textoSql: string,
        parametros: readonly unknown[] = [],
      ) => ejecutarConsultaEnConexionMysql<T>(conexion, textoSql, parametros),
      release: (err?: boolean | Error) => {
        if (err) {
          conexion.destroy();
        } else {
          conexion.release();
        }
      },
    };
  }

  const motor = await inicializarMotorLocalPersistente();
  const liberarTurno = await adquirirTurnoLocal();
  let liberado = false;

  return {
    query: <T extends object = Record<string, unknown>>(
      textoSql: string,
      parametros: readonly unknown[] = [],
    ) => consultarLocal<T>(motor, textoSql, parametros),
    release: () => {
      if (!liberado) {
        liberado = true;
        liberarTurno();
      }
    },
  };
}

/**
 * Ejecuta una operación atómica dentro de una transacción SQL (`BEGIN` / `COMMIT` / `ROLLBACK`),
 * preservando el error original ante fallos de `ROLLBACK` y descartando conexiones defectuosas del pool MySQL.
 */
export async function ejecutarEnTransaccion<T>(
  operacion: (cliente: ClienteTransaccion) => Promise<T>,
  obtenerCliente: () => Promise<ClientePoolTransaccional> = obtenerClientePorDefecto,
): Promise<T> {
  const cliente = await obtenerCliente();
  const clienteTransaccion: ClienteTransaccion = {
    query: <R extends object = Record<string, unknown>>(
      textoSql: string,
      parametros: readonly unknown[] = [],
    ) => cliente.query<R>(textoSql, [...parametros]),
  };

  let errorEnRollback: Error | undefined;

  try {
    await cliente.query('BEGIN');
    const resultado = await operacion(clienteTransaccion);
    await cliente.query('COMMIT');
    return resultado;
  } catch (error: unknown) {
    try {
      await cliente.query('ROLLBACK');
    } catch (falloRollback: unknown) {
      errorEnRollback =
        falloRollback instanceof Error
          ? falloRollback
          : new Error('Error al revertir la transacción SQL.');
      console.error('[db:rollback]', errorEnRollback.message);
    }
    throw error;
  } finally {
    cliente.release(errorEnRollback);
  }
}

/**
 * Cierra ordenadamente el pool de conexiones MySQL o la instancia SQL local.
 */
export async function cerrarBaseDatos(): Promise<void> {
  if (poolMysqlActivo) {
    const pool = poolMysqlActivo;
    poolMysqlActivo = null;
    await pool.end();
  }
  if (motorLocalRespaldo) {
    const motor = motorLocalRespaldo;
    motorLocalRespaldo = null;
    await motor.close();
  }
  modoDetectado = null;
}

export const poolDb = {
  query: consultar,
  end: cerrarBaseDatos,
};
