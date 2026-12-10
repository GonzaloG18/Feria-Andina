import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { crearAplicacion } from '../app.js';
import { cerrarBaseDatos, consultar } from '../config/db.js';
import { crearTablasEsquema } from '../config/inicializarDb.js';
import { firmarTokenAcceso } from '../utils/seguridad.js';

const COOPERATIVA_VICTIMA_ID = '11111111-1111-4111-8111-111111111111';
const ADMIN_ID = '99999999-9999-4999-8999-999999999991';

describe('Seguridad OWASP Top 10:2025 · Control de acceso en registro y sesión JWT', () => {
  const app = crearAplicacion();

  beforeAll(async () => {
    await crearTablasEsquema();
  }, 30_000);

  beforeEach(async () => {
    await consultar('DELETE FROM items_pedido');
    await consultar('DELETE FROM pedidos');
    await consultar('DELETE FROM productos');
    await consultar('DELETE FROM usuarios');
    await consultar('DELETE FROM cooperativas');

    await consultar(
      `INSERT INTO cooperativas (id, nombre, region, activa)
       VALUES (?, ?, ?, ?)`,
      [COOPERATIVA_VICTIMA_ID, 'Manos de la Quebrada', 'Purmamarca', true],
    );
  });

  afterAll(async () => {
    await cerrarBaseDatos();
  });

  it('OWASP A01:2025 (Broken Access Control): bloquea con 403 que un visitante anónimo se auto-registre como cooperativa o administrador para secuestrar una cooperativa existente', async () => {
    const intentoCooperativa = await request(app)
      .post('/autenticacion/registro')
      .send({
        correo: 'atacante@externo.org',
        nombre: 'Atacante Externo',
        contrasena: 'ClaveAtacanteSegura2026!',
        rol: 'cooperativa',
        cooperativaId: COOPERATIVA_VICTIMA_ID,
      });

    expect(intentoCooperativa.status).toBe(403);
    expect(intentoCooperativa.body).toHaveProperty('error');

    const intentoAdmin = await request(app)
      .post('/autenticacion/registro')
      .send({
        correo: 'admin-falso@externo.org',
        nombre: 'Admin Falso',
        contrasena: 'ClaveAtacanteSegura2026!',
        rol: 'administrador',
      });

    expect(intentoAdmin.status).toBe(403);

    const filasUsuarios = await consultar<{ total: number | string }>(
      'SELECT COUNT(*) AS total FROM usuarios',
    );
    expect(Number(filasUsuarios.rows[0]?.total ?? 0)).toBe(0);
  });

  it('OWASP A01:2025: permite auto-registro público únicamente como comprador (cooperativaId siempre null) y exige JWT de administrador para dar de alta cuentas de cooperativa', async () => {
    const registroComprador = await request(app)
      .post('/autenticacion/registro')
      .send({
        correo: 'compradora.legitima@feria.local',
        nombre: 'Mariana Vilte',
        contrasena: 'ClaveSeguraCompradora2026!',
        cooperativaId: COOPERATIVA_VICTIMA_ID,
      });

    expect(registroComprador.status).toBe(201);
    expect(registroComprador.body.usuario).toMatchObject({
      correo: 'compradora.legitima@feria.local',
      rol: 'comprador',
      cooperativaId: null,
    });

    const tokenAdmin = firmarTokenAcceso({
      id: ADMIN_ID,
      rol: 'administrador',
      cooperativaId: null,
    });

    const altaCoopPorAdmin = await request(app)
      .post('/autenticacion/registro')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({
        correo: 'delegada@quebrada.org',
        nombre: 'Delegada Quebrada',
        contrasena: 'ClaveDelegadaCooperativa2026!',
        rol: 'cooperativa',
        cooperativaId: COOPERATIVA_VICTIMA_ID,
      });

    expect(altaCoopPorAdmin.status).toBe(201);
    expect(altaCoopPorAdmin.body.usuario).toMatchObject({
      correo: 'delegada@quebrada.org',
      rol: 'cooperativa',
      cooperativaId: COOPERATIVA_VICTIMA_ID,
    });
  });

  it('OWASP A07:2025 (Authentication Failures): rechaza con 401 un token JWT cuyo payload fue adulterado para escalar rol sin conocer JWT_SECRET', async () => {
    const tokenValidoComprador = firmarTokenAcceso({
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
      rol: 'comprador',
      cooperativaId: null,
    });
    const partes = tokenValidoComprador.split('.');
    const cargaAdulterada = Buffer.from(
      JSON.stringify({
        sub: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
        rol: 'administrador',
        cooperativaId: COOPERATIVA_VICTIMA_ID,
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 3600,
      }),
    ).toString('base64url');
    const tokenAdulterado = `${partes[0] ?? ''}.${cargaAdulterada}.${partes[2] ?? ''}`;

    const respuesta = await request(app)
      .get('/pedidos')
      .set('Authorization', `Bearer ${tokenAdulterado}`);

    expect(respuesta.status).toBe(401);
  });
});
