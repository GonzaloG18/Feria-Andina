import { rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { cerrarBaseDatos, consultar, resolverMotorSql } from '../config/db.js';
import { asegurarEsquemaYDatosIniciales } from '../config/inicializarDb.js';

async function reiniciarBaseDatosDesarrollo(): Promise<void> {
  if (process.env['NODE_ENV'] === 'production') {
    throw new Error('db:reset está bloqueado en NODE_ENV=production por seguridad.');
  }

  const modo = await resolverMotorSql();
  if (modo === 'sql-local-persistente') {
    await cerrarBaseDatos();
    const rutaLocal = resolve(process.cwd(), 'data', 'feria-andina-sql');
    rmSync(rutaLocal, { recursive: true, force: true });
  } else {
    await consultar('DELETE FROM items_pedido');
    await consultar('DELETE FROM pedidos');
    await consultar('DELETE FROM productos');
    await consultar('DELETE FROM usuarios');
    await consultar('DELETE FROM cooperativas');
  }

  await asegurarEsquemaYDatosIniciales(true);
  await cerrarBaseDatos();
  console.info('[db:reset] Base de datos reiniciada con el esquema y semilla oficial de Feria Andina.');
}

void reiniciarBaseDatosDesarrollo().catch((error: unknown) => {
  const mensaje = error instanceof Error ? error.message : 'Error al reiniciar base de datos.';
  console.error('[db:reset:error]', mensaje);
  process.exit(1);
});
