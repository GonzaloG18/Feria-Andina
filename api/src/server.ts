import { crearAplicacion } from './app.js';
import { cerrarBaseDatos, obtenerModoMotorActual } from './config/db.js';
import { asegurarEsquemaYDatosIniciales } from './config/inicializarDb.js';

const puertoEnv = Number(process.env['PORT'] ?? '4000');
const puerto = Number.isInteger(puertoEnv) && puertoEnv > 0 ? puertoEnv : 4000;

async function iniciarServidor(): Promise<void> {
  await asegurarEsquemaYDatosIniciales(true);

  const app = crearAplicacion();
  const servidor = app.listen(puerto, () => {
    const modoSql = obtenerModoMotorActual() ?? 'mysql';
    console.info(`API de Feria Andina escuchando en puerto ${puerto} (motor SQL: ${modoSql})`);
  });

  async function cerrarOrdenadamente(senal: string): Promise<void> {
    console.info(`Recibida señal ${senal}, cerrando servidor...`);
    servidor.close(async () => {
      await cerrarBaseDatos();
      process.exit(0);
    });
  }

  process.on('SIGTERM', () => {
    void cerrarOrdenadamente('SIGTERM');
  });

  process.on('SIGINT', () => {
    void cerrarOrdenadamente('SIGINT');
  });
}

void iniciarServidor().catch((error: unknown) => {
  const mensaje = error instanceof Error ? error.message : 'Error fatal al iniciar la API';
  console.error('[server:fatal]', mensaje);
  process.exit(1);
});
