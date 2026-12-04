import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import express from 'express';
import { crearAplicacion } from '../app.js';
import type { RequestAutenticado } from '../middlewares/autenticacion.js';
import { ErrorAplicacion, manejadorErrores } from '../middlewares/errores.js';
import { pedidoRouter } from '../routes/pedidoRoutes.js';
import { crearCooperativa, obtenerCooperativaPorId } from '../services/cooperativaService.js';
import {
  crearPedido,
  esEstadoPedidoValido,
  esTransicionEstadoValida,
  puedeUsuarioCambiarEstadoPedido,
  puedeUsuarioVerPedido,
} from '../services/pedidoService.js';
import { hashearContrasena, verificarContrasena } from '../utils/seguridad.js';
import { leerCuerpoObjeto } from '../utils/validacion.js';

describe('Seguridad con bcrypt', () => {
  it('genera hash seguro y valida contraseñas correctas e incorrectas', async () => {
    const hash = await hashearContrasena('claveAndinaSegura2026');
    assert.ok(hash.startsWith('$2b$12$'));
    assert.equal(await verificarContrasena('claveAndinaSegura2026', hash), true);
    assert.equal(await verificarContrasena('claveIncorrecta2026', hash), false);
    assert.equal(await verificarContrasena('', hash), false);
  });

  it('rechaza contraseñas con menos de 10 caracteres', async () => {
    await assert.rejects(
      async () => hashearContrasena('corta123'),
      /al menos 10 caracteres/,
    );
  });
});

describe('Validación de payloads', () => {
  it('acepta objetos planos y rechaza nulos, arreglos o primitivos', () => {
    const resultado = leerCuerpoObjeto({ nombre: 'Quinua Real' });
    assert.equal(resultado['nombre'], 'Quinua Real');

    assert.throws(() => leerCuerpoObjeto(null), ErrorAplicacion);
    assert.throws(() => leerCuerpoObjeto(['item']), ErrorAplicacion);
    assert.throws(() => leerCuerpoObjeto('texto'), ErrorAplicacion);
  });
});

describe('Aplicación Express y middlewares de seguridad', () => {
  let servidor: Server;
  let urlBase = '';

  before(async () => {
    const app = crearAplicacion();
    await new Promise<void>((resolve) => {
      servidor = app.listen(0, '127.0.0.1', () => {
        const direccion = servidor.address() as AddressInfo;
        urlBase = `http://127.0.0.1:${direccion.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => {
      servidor.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it('responde / y /salud con cabeceras de seguridad y sin x-powered-by', async () => {
    const rRaiz = await fetch(`${urlBase}/`);
    assert.equal(rRaiz.status, 200);
    const cuerpoRaiz = (await rRaiz.json()) as { servicio: string; estado: string };
    assert.equal(cuerpoRaiz.estado, 'ok');

    const respuesta = await fetch(`${urlBase}/salud`);
    assert.equal(respuesta.status, 200);
    assert.equal(respuesta.headers.get('x-powered-by'), null);
    assert.equal(respuesta.headers.get('x-content-type-options'), 'nosniff');
    assert.deepEqual(await respuesta.json(), { estado: 'ok' });
  });

  it('bloquea GET /pedidos, GET /pedidos/:id y PATCH /pedidos/:id/estado con 401 sin token', async () => {
    const rListado = await fetch(`${urlBase}/pedidos`);
    assert.equal(rListado.status, 401);

    const rDetalle = await fetch(`${urlBase}/pedidos/ped-123`);
    assert.equal(rDetalle.status, 401);

    const rEstado = await fetch(`${urlBase}/pedidos/ped-123/estado`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ estado: 'confirmado' }),
    });
    assert.equal(rEstado.status, 401);
  });

  it('bloquea POST /cooperativas con 401 cuando no hay token de administrador', async () => {
    const respuesta = await fetch(`${urlBase}/cooperativas`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nombre: 'Coop. Puna Norte', region: 'Jujuy' }),
    });
    assert.equal(respuesta.status, 401);
  });

  it('responde 404 en rutas inexistentes', async () => {
    const respuesta = await fetch(`${urlBase}/ruta-inexistente`);
    assert.equal(respuesta.status, 404);
  });
});

describe('Rutas /pedidos con contexto autenticado (validación de contratos)', () => {
  let servidorAuth: Server;
  let urlBaseAuth = '';

  before(async () => {
    const appPrueba = express();
    appPrueba.use(express.json());
    appPrueba.use((req: RequestAutenticado, _res, next) => {
      req.usuario = {
        id: 'comprador-1',
        rol: 'comprador',
        cooperativaId: null,
      };
      next();
    });
    appPrueba.use('/pedidos', pedidoRouter);
    appPrueba.use(manejadorErrores);

    await new Promise<void>((resolve) => {
      servidorAuth = appPrueba.listen(0, '127.0.0.1', () => {
        const direccion = servidorAuth.address() as AddressInfo;
        urlBaseAuth = `http://127.0.0.1:${direccion.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => {
      servidorAuth.close((err) => (err ? reject(err) : resolve()));
    });
  });

  const headersConBearer = {
    Authorization: 'Bearer token-prueba-local',
    'Content-Type': 'application/json',
  };

  it('rechaza GET /pedidos con estado inválido devolviendo 400', async () => {
    const respuesta = await fetch(`${urlBaseAuth}/pedidos?estado=desconocido`, {
      headers: headersConBearer,
    });
    assert.equal(respuesta.status, 400);
  });

  it('rechaza PATCH /pedidos/:id/estado con estado inválido devolviendo 400', async () => {
    const respuesta = await fetch(`${urlBaseAuth}/pedidos/ped-1/estado`, {
      method: 'PATCH',
      headers: headersConBearer,
      body: JSON.stringify({ estado: 'inexistente' }),
    });
    assert.equal(respuesta.status, 400);
  });

  it('rechaza POST /pedidos con productos duplicados devolviendo 400 sin tocar la base', async () => {
    const respuesta = await fetch(`${urlBaseAuth}/pedidos`, {
      method: 'POST',
      headers: headersConBearer,
      body: JSON.stringify({
        cooperativaId: 'coop-1',
        items: [
          { productoId: 'prod-1', cantidad: 1 },
          { productoId: 'prod-1', cantidad: 2 },
        ],
      }),
    });
    assert.equal(respuesta.status, 400);
  });
});

describe('Reglas de dominio y seguridad de pedidos (máquina de estados y anti-IDOR)', () => {
  it('valida estados y transiciones permitidas e inválidas del pedido', () => {
    assert.equal(esEstadoPedidoValido('pendiente'), true);
    assert.equal(esEstadoPedidoValido('archivado'), false);

    assert.equal(esTransicionEstadoValida('pendiente', 'confirmado'), true);
    assert.equal(esTransicionEstadoValida('pendiente', 'cancelado'), true);
    assert.equal(esTransicionEstadoValida('confirmado', 'enviado'), true);
    assert.equal(esTransicionEstadoValida('enviado', 'entregado'), true);

    assert.equal(esTransicionEstadoValida('pendiente', 'entregado'), false);
    assert.equal(esTransicionEstadoValida('entregado', 'cancelado'), false);
    assert.equal(esTransicionEstadoValida('cancelado', 'pendiente'), false);
  });

  it('aplica control anti-IDOR en lectura y cambio de estado según rol y propiedad', () => {
    const pedidoBase = {
      compradorId: 'comp-1',
      cooperativaId: 'coop-1',
      estado: 'pendiente' as const,
    };

    const compradorPropio = { id: 'comp-1', rol: 'comprador' as const, cooperativaId: null };
    const compradorAjeno = { id: 'comp-2', rol: 'comprador' as const, cooperativaId: null };
    const coopPropia = { id: 'usr-coop-1', rol: 'cooperativa' as const, cooperativaId: 'coop-1' };
    const coopAjena = { id: 'usr-coop-2', rol: 'cooperativa' as const, cooperativaId: 'coop-2' };

    assert.equal(puedeUsuarioVerPedido(pedidoBase, compradorPropio), true);
    assert.equal(puedeUsuarioVerPedido(pedidoBase, compradorAjeno), false);
    assert.equal(puedeUsuarioVerPedido(pedidoBase, coopPropia), true);
    assert.equal(puedeUsuarioVerPedido(pedidoBase, coopAjena), false);

    // Comprador solo puede cancelar su propio pedido pendiente; no puede auto-confirmarlo
    assert.equal(puedeUsuarioCambiarEstadoPedido(pedidoBase, 'cancelado', compradorPropio), true);
    assert.equal(puedeUsuarioCambiarEstadoPedido(pedidoBase, 'confirmado', compradorPropio), false);
    assert.equal(puedeUsuarioCambiarEstadoPedido(pedidoBase, 'cancelado', compradorAjeno), false);

    // Cooperativa solo puede cambiar estado de pedidos dirigidos a su cooperativa
    assert.equal(puedeUsuarioCambiarEstadoPedido(pedidoBase, 'confirmado', coopPropia), true);
    assert.equal(puedeUsuarioCambiarEstadoPedido(pedidoBase, 'confirmado', coopAjena), false);
  });

  it('valida precondiciones de crearPedido antes de abrir transacción', async () => {
    await assert.rejects(
      async () => crearPedido({ compradorId: 'comp-1', cooperativaId: '', items: [{ productoId: 'p1', cantidad: 1 }] }),
      (err: unknown) => err instanceof ErrorAplicacion && err.codigoEstado === 400,
    );

    await assert.rejects(
      async () => crearPedido({ compradorId: 'comp-1', cooperativaId: 'coop-1', items: [] }),
      (err: unknown) => err instanceof ErrorAplicacion && err.codigoEstado === 400,
    );

    await assert.rejects(
      async () => crearPedido({ compradorId: 'comp-1', cooperativaId: 'coop-1', items: [{ productoId: 'p1', cantidad: 0 }] }),
      (err: unknown) => err instanceof ErrorAplicacion && err.codigoEstado === 400,
    );
  });
});

describe('Servicio de cooperativas (validación de dominio)', () => {
  it('rechaza identificadores vacíos y campos obligatorios faltantes con ErrorAplicacion 400', async () => {
    await assert.rejects(
      async () => obtenerCooperativaPorId('   '),
      (err: unknown) => err instanceof ErrorAplicacion && err.codigoEstado === 400,
    );

    await assert.rejects(
      async () => crearCooperativa({ nombre: '', region: 'Salta' }),
      (err: unknown) => err instanceof ErrorAplicacion && err.codigoEstado === 400,
    );

    await assert.rejects(
      async () => crearCooperativa({ nombre: 'Coop. Andina', region: '   ' }),
      (err: unknown) => err instanceof ErrorAplicacion && err.codigoEstado === 400,
    );
  });
});
