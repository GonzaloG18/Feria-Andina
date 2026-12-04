import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { ErrorHttp, solicitarJson } from '../services/httpCliente';
import { actualizarEstadoPedido, obtenerPedido } from '../services/pedidoService';
import { crearStore } from '../store';
import { obtenerCatalogoProductos, reiniciarCatalogo } from '../store/slices/catalogoSlice';
import {
  cargarProductos,
  establecerErrorProductos,
  establecerProductos,
} from '../store/slices/productoSlice';
import type { Pedido, Producto } from '../types/dominio';

const productoEjemplo: Producto = {
  id: 'prod-1',
  cooperativaId: 'coop-1',
  nombre: 'Quinua Real Orgánica',
  descripcion: 'Grano entero seleccionado de altura',
  precioUnitario: 2500,
  stock: 40,
  unidad: 'kg',
};

const pedidoEjemplo: Pedido = {
  id: 'ped-1',
  compradorId: 'comp-1',
  cooperativaId: 'coop-1',
  estado: 'confirmado',
  items: [{ productoId: 'prod-1', cantidad: 2, precioUnitario: 2500 }],
  total: 5000,
  creadoEn: '2026-12-04T04:15:00.000Z',
};

const fetchOriginal = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = fetchOriginal;
});

describe('Redux Toolkit store, productoSlice y catalogoSlice', () => {
  it('actualiza la lista de productos y limpia estados de error', () => {
    const store = crearStore();
    store.dispatch(establecerErrorProductos('Error previo'));
    assert.equal(store.getState().producto.error, 'Error previo');

    store.dispatch(establecerProductos([productoEjemplo]));
    const estado = store.getState().producto;
    assert.equal(estado.lista.length, 1);
    assert.equal(estado.lista[0]?.nombre, 'Quinua Real Orgánica');
    assert.equal(estado.error, null);
    assert.equal(estado.cargando, false);
  });

  it('carga productos mediante el thunk cargarProductos usando productoService', async () => {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ productos: [productoEjemplo] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;

    const store = crearStore();
    await store.dispatch(cargarProductos('http://127.0.0.1:4000'));

    const estado = store.getState().producto;
    assert.equal(estado.cargando, false);
    assert.equal(estado.error, null);
    assert.equal(estado.lista.length, 1);
    assert.equal(estado.lista[0]?.id, 'prod-1');
  });

  it('maneja estados idle -> loading -> succeeded y failed en catalogoSlice', async () => {
    const coopUuid = '22222222-2222-4222-8222-222222222222';
    const store = crearStore();
    assert.equal(store.getState().catalogo.estado, 'idle');

    globalThis.fetch = (async (input: RequestInfo | URL) => {
      assert.equal(
        String(input),
        `http://127.0.0.1:4000/productos?cooperativaId=${coopUuid}&pagina=2`,
      );
      return new Response(
        JSON.stringify({
          productos: [
            { id: 'p-10', nombre: 'Quinua Real', precio: 3200, stock: 5, cooperativaId: coopUuid },
          ],
          paginacion: {
            cooperativaId: coopUuid,
            pagina: 2,
            porPagina: 20,
            cantidad: 1,
            haySiguiente: false,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    await store.dispatch(
      obtenerCatalogoProductos({
        cooperativaId: coopUuid,
        pagina: 2,
        urlBaseApi: 'http://127.0.0.1:4000',
      }),
    );
    assert.equal(store.getState().catalogo.estado, 'succeeded');
    assert.equal(store.getState().catalogo.paginaActual, 2);
    assert.equal(store.getState().catalogo.haySiguiente, false);
    assert.equal(store.getState().catalogo.productos.length, 1);

    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ error: 'Parámetro inválido.' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;

    await store.dispatch(
      obtenerCatalogoProductos({
        cooperativaId: 'invalido',
        pagina: 1,
        urlBaseApi: 'http://127.0.0.1:4000',
      }),
    );
    assert.equal(store.getState().catalogo.estado, 'failed');
    assert.equal(store.getState().catalogo.error, 'Parámetro inválido.');

    store.dispatch(reiniciarCatalogo());
    assert.equal(store.getState().catalogo.estado, 'idle');
  });
});

describe('Cliente HTTP y pedidoService en /web', () => {
  it('lanza ErrorHttp con el mensaje del backend ante respuestas no exitosas', async () => {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ error: 'No autorizado.' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;

    await assert.rejects(
      async () => solicitarJson('http://127.0.0.1:4000/pedidos'),
      (error: unknown) =>
        error instanceof ErrorHttp &&
        error.codigoEstado === 401 &&
        error.message === 'No autorizado.',
    );
  });

  it('consulta detalle y cambia estado de pedido enviando Authorization Bearer', async () => {
    const llamadas: Array<{ url: string; metodo: string; auth: string | null }> = [];

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const encabezados = new Headers(init?.headers);
      llamadas.push({
        url: String(input),
        metodo: init?.method ?? 'GET',
        auth: encabezados.get('Authorization'),
      });

      return new Response(JSON.stringify({ pedido: pedidoEjemplo }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    const detalle = await obtenerPedido('ped-1', 'mi-token', 'http://127.0.0.1:4000');
    assert.equal(detalle.id, 'ped-1');

    const actualizado = await actualizarEstadoPedido(
      'ped-1',
      'confirmado',
      'mi-token',
      'http://127.0.0.1:4000',
    );
    assert.equal(actualizado.estado, 'confirmado');

    assert.equal(llamadas.length, 2);
    assert.equal(llamadas[0]?.url, 'http://127.0.0.1:4000/pedidos/ped-1');
    assert.equal(llamadas[0]?.metodo, 'GET');
    assert.equal(llamadas[0]?.auth, 'Bearer mi-token');
    assert.equal(llamadas[1]?.url, 'http://127.0.0.1:4000/pedidos/ped-1/estado');
    assert.equal(llamadas[1]?.metodo, 'PATCH');
  });
});
