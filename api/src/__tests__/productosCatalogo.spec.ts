import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ResultadoConsulta } from '../config/db.js';

vi.mock('../config/db.js', () => ({
  consultar: vi.fn(),
  ejecutarEnTransaccion: vi.fn(),
  cerrarBaseDatos: vi.fn(),
  obtenerModoMotorActual: vi.fn(() => 'mysql'),
  poolDb: { end: vi.fn(), query: vi.fn() },
}));

import { crearAplicacion } from '../app.js';
import { consultar } from '../config/db.js';
import type { ProductoCatalogo } from '../services/productoService.js';

const consultarMock = vi.mocked(consultar);
const COOPERATIVA_UUID = '22222222-2222-4222-8222-222222222222';

function crearResultadoMock<T extends object>(filas: T[]): ResultadoConsulta<T> {
  return {
    rowCount: filas.length,
    rows: filas,
  };
}

describe('GET /productos · Catálogo paginado por cooperativa UUID con SQL MySQL (Supertest)', () => {
  const app = crearAplicacion();

  beforeEach(() => {
    consultarMock.mockReset();
  });

  it('responde 200 OK filtrando por cooperativaId UUID en camelCase y calculando haySiguiente=false cuando caben en 1 página', async () => {
    const filasSimuladas: ProductoCatalogo[] = [
      {
        id: '33333333-3333-4333-8333-333333333331',
        nombre: 'Quinua Real Orgánica',
        precio: 3200,
        stock: 45,
        cooperativaId: COOPERATIVA_UUID,
      },
      {
        id: '33333333-3333-4333-8333-333333333332',
        nombre: 'Miel Pura de Queñua',
        precio: 4500,
        stock: 19,
        cooperativaId: COOPERATIVA_UUID,
      },
    ];
    consultarMock.mockResolvedValueOnce(crearResultadoMock(filasSimuladas));

    const respuesta = await request(app)
      .get('/productos')
      .query({ cooperativaId: COOPERATIVA_UUID.toUpperCase() });

    expect(respuesta.status).toBe(200);
    expect(respuesta.body).toEqual({
      productos: filasSimuladas,
      paginacion: {
        cooperativaId: COOPERATIVA_UUID,
        pagina: 1,
        porPagina: 20,
        cantidad: 2,
        haySiguiente: false,
      },
    });

    expect(consultarMock).toHaveBeenCalledTimes(1);
    const llamada = consultarMock.mock.calls[0];
    expect(llamada).toBeDefined();
    const [sqlEjecutado, parametrosEjecutados] = llamada ?? ['', []];

    expect(sqlEjecutado).toContain(
      'SELECT id, nombre, precio_unitario AS precio, stock, cooperativa_id AS "cooperativaId"',
    );
    expect(sqlEjecutado).not.toContain('SELECT *');
    expect(sqlEjecutado).toContain('WHERE cooperativa_id = ? AND activo = TRUE');
    expect(sqlEjecutado).toContain('LIMIT ? OFFSET ?');
    expect(parametrosEjecutados).toEqual([COOPERATIVA_UUID, 21, 0]);
  });

  it('responde 200 OK devolviendo máximo 20 productos y haySiguiente=true cuando existen más registros, con OFFSET correcto', async () => {
    const veintiunProductos: ProductoCatalogo[] = Array.from({ length: 21 }, (_, i) => ({
      id: `prod-${i + 1}`,
      nombre: `Producto ${i + 1}`,
      precio: 1000,
      stock: 5,
      cooperativaId: COOPERATIVA_UUID,
    }));
    consultarMock.mockResolvedValueOnce(crearResultadoMock(veintiunProductos));

    const respuesta = await request(app)
      .get('/productos')
      .query({ cooperativaId: COOPERATIVA_UUID, pagina: '3' });

    expect(respuesta.status).toBe(200);
    expect(respuesta.body.productos).toHaveLength(20);
    expect(respuesta.body.paginacion).toEqual({
      cooperativaId: COOPERATIVA_UUID,
      pagina: 3,
      porPagina: 20,
      cantidad: 20,
      haySiguiente: true,
    });
    expect(consultarMock).toHaveBeenCalledWith(expect.any(String), [COOPERATIVA_UUID, 21, 40]);
  });

  it('responde 400 Bad Request cuando falta el parámetro obligatorio cooperativaId', async () => {
    const respuesta = await request(app).get('/productos');

    expect(respuesta.status).toBe(400);
    expect(respuesta.body).toEqual({
      error: expect.stringContaining('cooperativaId'),
    });
    expect(consultarMock).not.toHaveBeenCalled();
  });

  it('responde 400 Bad Request cuando cooperativaId no tiene formato UUID válido', async () => {
    for (const idInvalido of ['no-es-uuid', '4', '0']) {
      const respuesta = await request(app)
        .get('/productos')
        .query({ cooperativaId: idInvalido });

      expect(respuesta.status).toBe(400);
      expect(respuesta.body).toHaveProperty('error');
    }

    expect(consultarMock).not.toHaveBeenCalled();
  });

  it('responde 400 Bad Request cuando pagina tiene un valor inválido (texto, negativo, cero o decimal)', async () => {
    const valoresInvalidos = ['abc', '-1', '0', '1.5'];

    for (const paginaInvalida of valoresInvalidos) {
      const respuesta = await request(app)
        .get('/productos')
        .query({ cooperativaId: COOPERATIVA_UUID, pagina: paginaInvalida });

      expect(respuesta.status).toBe(400);
      expect(respuesta.body).toEqual({
        error: expect.stringContaining('pagina'),
      });
    }

    expect(consultarMock).not.toHaveBeenCalled();
  });
});
