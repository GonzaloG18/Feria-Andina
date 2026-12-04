import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import express from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { crearAplicacion } from '../app.js';
import { consultar, poolDb } from '../config/db.js';
import type { RequestAutenticado } from '../middlewares/autenticacion.js';

/**
 * Suite de integración con Supertest para `POST /pedidos` ejecutada contra un motor
 * PostgreSQL real (vía `pg.Pool` sobre protocolo TCP PostgreSQL de PGlite o instancia
 * externa si se define `DATABASE_URL`), sin mockear ninguna consulta SQL ni transacción.
 */

const TOKEN_COMPRADOR_PRUEBA = 'token-integracion-comprador';
const COMPRADOR_ID = '11111111-1111-4111-8111-111111111111';
const COOPERATIVA_ID = '22222222-2222-4222-8222-222222222222';
const PRODUCTO_QUINUA_ID = '33333333-3333-4333-8333-333333333331';
const PRODUCTO_MIEL_ID = '33333333-3333-4333-8333-333333333332';

const DDL_ESQUEMA_PRUEBA = `
  CREATE TABLE IF NOT EXISTS cooperativas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nombre VARCHAR(150) NOT NULL UNIQUE,
    region VARCHAR(100) NOT NULL,
    activa BOOLEAN NOT NULL DEFAULT true,
    creada_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );

  CREATE TABLE IF NOT EXISTS usuarios (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    correo VARCHAR(150) NOT NULL UNIQUE,
    nombre VARCHAR(150) NOT NULL,
    rol VARCHAR(30) NOT NULL,
    cooperativa_id UUID REFERENCES cooperativas(id) ON DELETE RESTRICT,
    hash_contrasena TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS productos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cooperativa_id UUID NOT NULL REFERENCES cooperativas(id) ON DELETE RESTRICT,
    nombre VARCHAR(150) NOT NULL,
    descripcion TEXT NOT NULL DEFAULT '',
    precio_unitario NUMERIC(12, 2) NOT NULL CHECK (precio_unitario > 0),
    stock INTEGER NOT NULL CHECK (stock >= 0),
    unidad VARCHAR(40) NOT NULL,
    activo BOOLEAN NOT NULL DEFAULT true
  );

  CREATE TABLE IF NOT EXISTS pedidos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    comprador_id UUID NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
    cooperativa_id UUID NOT NULL REFERENCES cooperativas(id) ON DELETE RESTRICT,
    estado VARCHAR(20) NOT NULL DEFAULT 'pendiente',
    total NUMERIC(12, 2) NOT NULL CHECK (total >= 0),
    creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    actualizado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );

  CREATE TABLE IF NOT EXISTS items_pedido (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pedido_id UUID NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
    producto_id UUID NOT NULL REFERENCES productos(id) ON DELETE RESTRICT,
    cantidad INTEGER NOT NULL CHECK (cantidad > 0),
    precio_unitario NUMERIC(12, 2) NOT NULL CHECK (precio_unitario > 0),
    UNIQUE (pedido_id, producto_id)
  );
`;

function construirAppIntegracion() {
  const appRaiz = express();

  // Hidrata el contexto de sesión autenticada cuando llega el Bearer de prueba antes de crearAplicacion().
  appRaiz.use((req: RequestAutenticado, _res, next) => {
    if (req.headers.authorization === `Bearer ${TOKEN_COMPRADOR_PRUEBA}`) {
      req.usuario = {
        id: COMPRADOR_ID,
        rol: 'comprador',
        cooperativaId: null,
      };
    }
    next();
  });

  appRaiz.use(crearAplicacion());
  return appRaiz;
}

async function leerStockReal(productoId: string): Promise<number> {
  const resultado = await consultar<{ stock: number }>(
    'SELECT stock FROM productos WHERE id = $1',
    [productoId],
  );
  return resultado.rows[0]?.stock ?? -1;
}

async function contarFilasTabla(tabla: 'pedidos' | 'items_pedido'): Promise<number> {
  const sql =
    tabla === 'pedidos'
      ? 'SELECT COUNT(*)::int AS total FROM pedidos'
      : 'SELECT COUNT(*)::int AS total FROM items_pedido';
  const resultado = await consultar<{ total: number }>(sql);
  return resultado.rows[0]?.total ?? 0;
}

describe('POST /pedidos · Integración con Supertest y PostgreSQL real', () => {
  const app = construirAppIntegracion();
  let motorPgPrueba: PGlite | null = null;
  let servidorSocketPg: PGLiteSocketServer | null = null;

  beforeAll(async () => {
    if (!process.env['DATABASE_URL']) {
      const puertoPrueba = Number(process.env['PGPORT'] ?? '5433');
      motorPgPrueba = await PGlite.create();
      servidorSocketPg = new PGLiteSocketServer({
        db: motorPgPrueba,
        host: '127.0.0.1',
        port: puertoPrueba,
        maxConnections: 10,
      });
      await servidorSocketPg.start();
    }

    await poolDb.query(DDL_ESQUEMA_PRUEBA);
  }, 30_000);

  beforeEach(async () => {
    await poolDb.query(
      'TRUNCATE TABLE items_pedido, pedidos, productos, usuarios, cooperativas CASCADE',
    );

    await consultar(
      `INSERT INTO cooperativas (id, nombre, region, activa)
       VALUES ($1, $2, $3, $4)`,
      [COOPERATIVA_ID, 'Coop. Puna Norte', 'Jujuy', true],
    );

    await consultar(
      `INSERT INTO usuarios (id, correo, nombre, rol, cooperativa_id, hash_contrasena)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        COMPRADOR_ID,
        'comprador@feriaandina.org',
        'Ana Compradora',
        'comprador',
        null,
        '$2b$12$hashSimuladoSoloParaIntegracionDePedidos0000000000000',
      ],
    );

    await consultar(
      `INSERT INTO productos (id, cooperativa_id, nombre, descripcion, precio_unitario, stock, unidad)
       VALUES ($1, $2, $3, $4, $5, $6, $7),
              ($8, $2, $9, $10, $11, $12, $13)`,
      [
        PRODUCTO_QUINUA_ID,
        COOPERATIVA_ID,
        'Quinua Real Orgánica',
        'Grano entero de altura',
        3200,
        10,
        'kg',
        PRODUCTO_MIEL_ID,
        'Miel Pura de Queñua',
        'Cosecha altoandina',
        4500,
        3,
        'frasco 500g',
      ],
    );
  });

  afterAll(async () => {
    await poolDb.end();
    if (servidorSocketPg) {
      await servidorSocketPg.stop();
    }
    if (motorPgPrueba) {
      await motorPgPrueba.close();
    }
  });

  it('responde 201 Created en un pedido válido, persiste cabecera/ítems y descuenta el stock real en PostgreSQL', async () => {
    const respuesta = await request(app)
      .post('/pedidos')
      .set('Authorization', `Bearer ${TOKEN_COMPRADOR_PRUEBA}`)
      .send({
        cooperativaId: COOPERATIVA_ID,
        items: [
          { productoId: PRODUCTO_QUINUA_ID, cantidad: 4 },
          { productoId: PRODUCTO_MIEL_ID, cantidad: 3 },
        ],
      });

    expect(respuesta.status).toBe(201);
    expect(respuesta.body.pedido).toMatchObject({
      compradorId: COMPRADOR_ID,
      cooperativaId: COOPERATIVA_ID,
      estado: 'pendiente',
      total: 26300,
    });
    expect(respuesta.body.pedido.items).toHaveLength(2);

    // Verificación directa en PostgreSQL: stock descontado (10 -> 6 y 3 -> 0) y filas persistidas.
    expect(await leerStockReal(PRODUCTO_QUINUA_ID)).toBe(6);
    expect(await leerStockReal(PRODUCTO_MIEL_ID)).toBe(0);
    expect(await contarFilasTabla('pedidos')).toBe(1);
    expect(await contarFilasTabla('items_pedido')).toBe(2);
  });

  it('responde 400 Bad Request ante payloads inválidos (lista items vacía y cantidad negativa) sin tocar el stock', async () => {
    const respuestaItemsVacios = await request(app)
      .post('/pedidos')
      .set('Authorization', `Bearer ${TOKEN_COMPRADOR_PRUEBA}`)
      .send({
        cooperativaId: COOPERATIVA_ID,
        items: [],
      });

    expect(respuestaItemsVacios.status).toBe(400);
    expect(respuestaItemsVacios.body).toHaveProperty('error');

    const respuestaCantidadNegativa = await request(app)
      .post('/pedidos')
      .set('Authorization', `Bearer ${TOKEN_COMPRADOR_PRUEBA}`)
      .send({
        cooperativaId: COOPERATIVA_ID,
        items: [{ productoId: PRODUCTO_QUINUA_ID, cantidad: -2 }],
      });

    expect(respuestaCantidadNegativa.status).toBe(400);
    expect(respuestaCantidadNegativa.body).toHaveProperty('error');

    expect(await contarFilasTabla('pedidos')).toBe(0);
    expect(await leerStockReal(PRODUCTO_QUINUA_ID)).toBe(10);
  });

  it('responde 409 Conflict cuando la compra supera el stock disponible, haciendo ROLLBACK sin crear pedido ni alterar stock', async () => {
    // Intenta comprar 2 unidades de Quinua (stock 10, válido) + 4 de Miel (stock 3, insuficiente).
    // Verifica que el ROLLBACK de PostgreSQL revierta incluso el descuento parcial de Quinua.
    const respuesta = await request(app)
      .post('/pedidos')
      .set('Authorization', `Bearer ${TOKEN_COMPRADOR_PRUEBA}`)
      .send({
        cooperativaId: COOPERATIVA_ID,
        items: [
          { productoId: PRODUCTO_QUINUA_ID, cantidad: 2 },
          { productoId: PRODUCTO_MIEL_ID, cantidad: 4 },
        ],
      });

    expect(respuesta.status).toBe(409);
    expect(respuesta.body).toEqual({
      error: expect.stringContaining('Stock insuficiente'),
    });

    expect(await contarFilasTabla('pedidos')).toBe(0);
    expect(await contarFilasTabla('items_pedido')).toBe(0);
    expect(await leerStockReal(PRODUCTO_QUINUA_ID)).toBe(10);
    expect(await leerStockReal(PRODUCTO_MIEL_ID)).toBe(3);
  });
});
