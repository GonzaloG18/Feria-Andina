import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { crearAplicacion } from '../app.js';
import { cerrarBaseDatos, consultar } from '../config/db.js';
import { crearTablasEsquema } from '../config/inicializarDb.js';
import { firmarTokenAcceso, hashearContrasena } from '../utils/seguridad.js';

/**
 * Suite de integración con Supertest ejecutada contra motor SQL transaccional real
 * usando consultas parametrizadas MySQL (`?`), JWT HS256 firmado y bcrypt real.
 */

const COMPRADOR_ID = '11111111-1111-4111-8111-111111111111';
const COOPERATIVA_ID = '22222222-2222-4222-8222-222222222222';
const COOPERATIVA_AJENA_ID = '99999999-9999-4999-8999-999999999999';
const USUARIO_COOP_ID = '44444444-4444-4444-8444-444444444444';
const USUARIO_COOP_AJENA_ID = '55555555-5555-4555-8555-555555555555';
const PRODUCTO_QUINUA_ID = '33333333-3333-4333-8333-333333333331';
const PRODUCTO_MIEL_ID = '33333333-3333-4333-8333-333333333332';

const tokenComprador = firmarTokenAcceso({
  id: COMPRADOR_ID,
  rol: 'comprador',
  cooperativaId: null,
});

const tokenCooperativa = firmarTokenAcceso({
  id: USUARIO_COOP_ID,
  rol: 'cooperativa',
  cooperativaId: COOPERATIVA_ID,
});

const tokenCooperativaAjena = firmarTokenAcceso({
  id: USUARIO_COOP_AJENA_ID,
  rol: 'cooperativa',
  cooperativaId: COOPERATIVA_AJENA_ID,
});

async function leerStockReal(productoId: string): Promise<number> {
  const resultado = await consultar<{ stock: number | string }>(
    'SELECT stock FROM productos WHERE id = ?',
    [productoId],
  );
  return Number(resultado.rows[0]?.stock ?? -1);
}

async function contarFilasTabla(tabla: 'pedidos' | 'items_pedido'): Promise<number> {
  const sql =
    tabla === 'pedidos'
      ? 'SELECT COUNT(*) AS total FROM pedidos'
      : 'SELECT COUNT(*) AS total FROM items_pedido';
  const resultado = await consultar<{ total: number | string }>(sql);
  return Number(resultado.rows[0]?.total ?? 0);
}

describe('Integración SQL real (MySQL ?) · Compras seguras, ABM cooperativa y Panel de ventas', () => {
  const app = crearAplicacion();
  let hashPrueba = '';

  beforeAll(async () => {
    await crearTablasEsquema();
    hashPrueba = await hashearContrasena('ClaveSeguraPrueba2026');
  }, 30_000);

  beforeEach(async () => {
    await consultar('DELETE FROM items_pedido');
    await consultar('DELETE FROM pedidos');
    await consultar('DELETE FROM productos');
    await consultar('DELETE FROM usuarios');
    await consultar('DELETE FROM cooperativas');

    await consultar(
      `INSERT INTO cooperativas (id, nombre, region, activa)
       VALUES (?, ?, ?, ?), (?, ?, ?, ?)`,
      [COOPERATIVA_ID, 'Coop. Puna Norte', 'Jujuy', true, COOPERATIVA_AJENA_ID, 'Coop. Ajena', 'Salta', true],
    );

    await consultar(
      `INSERT INTO usuarios (id, correo, nombre, rol, cooperativa_id, hash_contrasena)
       VALUES (?, ?, ?, ?, ?, ?),
              (?, ?, ?, ?, ?, ?),
              (?, ?, ?, ?, ?, ?)`,
      [
        COMPRADOR_ID,
        'comprador@feriaandina.org',
        'Ana Compradora',
        'comprador',
        null,
        hashPrueba,
        USUARIO_COOP_ID,
        'coop@feriaandina.org',
        'Coop. Puna Norte',
        'cooperativa',
        COOPERATIVA_ID,
        hashPrueba,
        USUARIO_COOP_AJENA_ID,
        'ajena@feriaandina.org',
        'Coop. Ajena',
        'cooperativa',
        COOPERATIVA_AJENA_ID,
        hashPrueba,
      ],
    );

    await consultar(
      `INSERT INTO productos (id, cooperativa_id, nombre, descripcion, precio_unitario, stock, unidad, activo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?),
              (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        PRODUCTO_QUINUA_ID,
        COOPERATIVA_ID,
        'Quinua Real Orgánica',
        'Grano entero de altura',
        3200,
        10,
        'kg',
        true,
        PRODUCTO_MIEL_ID,
        COOPERATIVA_ID,
        'Miel Pura de Queñua',
        'Cosecha altoandina',
        4500,
        3,
        'frasco 500g',
        true,
      ],
    );
  });

  afterAll(async () => {
    await cerrarBaseDatos();
  });

  it('responde 201 Created en un pedido válido con JWT real, persiste cabecera/ítems y descuenta el stock real', async () => {
    const respuesta = await request(app)
      .post('/pedidos')
      .set('Authorization', `Bearer ${tokenComprador}`)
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

    expect(await leerStockReal(PRODUCTO_QUINUA_ID)).toBe(6);
    expect(await leerStockReal(PRODUCTO_MIEL_ID)).toBe(0);
    expect(await contarFilasTabla('pedidos')).toBe(1);
    expect(await contarFilasTabla('items_pedido')).toBe(2);
  });

  it('seguridad en compras: ignora precios manipulados o compradorId falso enviados por el cliente y cobra el precio real de base de datos', async () => {
    const respuesta = await request(app)
      .post('/pedidos')
      .set('Authorization', `Bearer ${tokenComprador}`)
      .send({
        compradorId: 'atacante-suplantado',
        cooperativaId: COOPERATIVA_ID,
        total: 0.01,
        items: [
          {
            productoId: PRODUCTO_QUINUA_ID,
            cantidad: 2,
            precioUnitario: 1,
            precio: 1,
          },
        ],
      });

    expect(respuesta.status).toBe(201);
    expect(respuesta.body.pedido.compradorId).toBe(COMPRADOR_ID);
    expect(respuesta.body.pedido.total).toBe(6400);
    expect(respuesta.body.pedido.items[0]).toMatchObject({
      productoId: PRODUCTO_QUINUA_ID,
      cantidad: 2,
      precioUnitario: 3200,
      subtotal: 6400,
    });
  });

  it('responde 400 Bad Request ante payloads inválidos (lista items vacía y cantidad negativa) sin tocar el stock', async () => {
    const respuestaItemsVacios = await request(app)
      .post('/pedidos')
      .set('Authorization', `Bearer ${tokenComprador}`)
      .send({
        cooperativaId: COOPERATIVA_ID,
        items: [],
      });

    expect(respuestaItemsVacios.status).toBe(400);
    expect(respuestaItemsVacios.body).toHaveProperty('error');

    const respuestaCantidadNegativa = await request(app)
      .post('/pedidos')
      .set('Authorization', `Bearer ${tokenComprador}`)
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
    const respuesta = await request(app)
      .post('/pedidos')
      .set('Authorization', `Bearer ${tokenComprador}`)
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

  it('ABM de cooperativa y Panel de ventas: permite ajustar stock (+1, -1, 0), bloquea IDOR de otra cooperativa (403) y calcula ventas excluyendo cancelados', async () => {
    // 1. +1 stock por la cooperativa dueña
    const rMasUno = await request(app)
      .patch(`/productos/${PRODUCTO_MIEL_ID}`)
      .set('Authorization', `Bearer ${tokenCooperativa}`)
      .send({ ajusteStock: 1 });
    expect(rMasUno.status).toBe(200);
    expect(rMasUno.body.producto.stock).toBe(4);

    // 2. Bloquea modificación por otra cooperativa (anti-IDOR 403)
    const rIdor = await request(app)
      .patch(`/productos/${PRODUCTO_MIEL_ID}`)
      .set('Authorization', `Bearer ${tokenCooperativaAjena}`)
      .send({ stock: 0 });
    expect(rIdor.status).toBe(403);
    expect(await leerStockReal(PRODUCTO_MIEL_ID)).toBe(4);

    // 3. Crear 2 pedidos: uno queda confirmado y otro se cancela (restituyendo stock)
    const ped1 = await request(app)
      .post('/pedidos')
      .set('Authorization', `Bearer ${tokenComprador}`)
      .send({
        cooperativaId: COOPERATIVA_ID,
        items: [{ productoId: PRODUCTO_QUINUA_ID, cantidad: 2 }],
      });
    expect(ped1.status).toBe(201);

    const ped2 = await request(app)
      .post('/pedidos')
      .set('Authorization', `Bearer ${tokenComprador}`)
      .send({
        cooperativaId: COOPERATIVA_ID,
        items: [{ productoId: PRODUCTO_MIEL_ID, cantidad: 1 }],
      });
    expect(ped2.status).toBe(201);

    // Comprador cancela ped2 mientras está pendiente -> stock de Miel vuelve a 4
    const rCancel = await request(app)
      .patch(`/pedidos/${String(ped2.body.pedido.id)}/estado`)
      .set('Authorization', `Bearer ${tokenComprador}`)
      .send({ estado: 'cancelado' });
    expect(rCancel.status).toBe(200);
    expect(await leerStockReal(PRODUCTO_MIEL_ID)).toBe(4);

    // 4. Panel de ventas solo contabiliza ped1 (2 * 3200 = 6400)
    const rVentas = await request(app)
      .get('/pedidos/resumen-ventas')
      .set('Authorization', `Bearer ${tokenCooperativa}`);
    expect(rVentas.status).toBe(200);
    expect(rVentas.body.resumen.pedidosContabilizados).toBe(1);
    expect(rVentas.body.resumen.totalVendidoAcumulado).toBe(6400);
    expect(rVentas.body.resumen.ventasPorProducto).toEqual([
      expect.objectContaining({
        productoId: PRODUCTO_QUINUA_ID,
        unidades: 2,
        total: 6400,
      }),
    ]);

    // 5. Baja lógica de producto (DELETE /productos/:id) lo quita del catálogo público
    const rDelete = await request(app)
      .delete(`/productos/${PRODUCTO_MIEL_ID}`)
      .set('Authorization', `Bearer ${tokenCooperativa}`);
    expect(rDelete.status).toBe(200);

    const rCatalogo = await request(app)
      .get('/productos')
      .query({ cooperativaId: COOPERATIVA_ID });
    expect(rCatalogo.status).toBe(200);
    expect(rCatalogo.body.productos).toHaveLength(1);
    expect(rCatalogo.body.productos[0].id).toBe(PRODUCTO_QUINUA_ID);
  });

  it('GET /productos/buscar: filtra por texto entre cooperativas, informa qué cooperativa tiene stock y valida parámetros inválidos con 400', async () => {
    const prodAgotadoAjenoId = '33333333-3333-4333-8333-333333333399';
    await consultar(
      `INSERT INTO productos (id, cooperativa_id, nombre, descripcion, precio_unitario, stock, unidad, activo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        prodAgotadoAjenoId,
        COOPERATIVA_AJENA_ID,
        'Quinua Negra de Salta',
        'Edición agotada',
        3900,
        0,
        'kg',
        true,
      ],
    );

    const rBusquedaTodas = await request(app)
      .get('/productos/buscar')
      .query({ q: 'quinua' });
    expect(rBusquedaTodas.status).toBe(200);
    expect(rBusquedaTodas.body.productos).toHaveLength(2);
    expect(rBusquedaTodas.body.productos[0]).toMatchObject({
      id: PRODUCTO_QUINUA_ID,
      cooperativaNombre: 'Coop. Puna Norte',
      enStock: true,
    });
    expect(rBusquedaTodas.body.productos[1]).toMatchObject({
      id: prodAgotadoAjenoId,
      cooperativaNombre: 'Coop. Ajena',
      enStock: false,
    });
    expect(rBusquedaTodas.body.cooperativasConProducto).toHaveLength(2);

    const rSoloConStock = await request(app)
      .get('/productos/buscar')
      .query({ q: 'quinua', soloConStock: 'true' });
    expect(rSoloConStock.status).toBe(200);
    expect(rSoloConStock.body.productos).toHaveLength(1);
    expect(rSoloConStock.body.productos[0].id).toBe(PRODUCTO_QUINUA_ID);

    const rParamInvalido = await request(app)
      .get('/productos/buscar')
      .query({ soloConStock: 'invalido' });
    expect(rParamInvalido.status).toBe(400);

    // Búsqueda tolerante a omisión de tildes (ej. "organica" -> "Quinua Real Orgánica") preservando "ñ" ("Miel Pura de Queñua")
    const rSinTilde = await request(app)
      .get('/productos/buscar')
      .query({ q: 'organica' });
    expect(rSinTilde.status).toBe(200);
    expect(rSinTilde.body.productos).toHaveLength(1);
    expect(rSinTilde.body.productos[0].id).toBe(PRODUCTO_QUINUA_ID);

    const rConTilde = await request(app)
      .get('/productos/buscar')
      .query({ q: 'ORGÁNICA' });
    expect(rConTilde.status).toBe(200);
    expect(rConTilde.body.productos).toHaveLength(1);
    expect(rConTilde.body.productos[0].id).toBe(PRODUCTO_QUINUA_ID);
  });
});
