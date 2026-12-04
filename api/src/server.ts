import { crearAplicacion } from './app.js';
import { poolDb } from './config/db.js';

const puertoEnv = Number(process.env['PORT'] ?? '4000');
const puerto = Number.isInteger(puertoEnv) && puertoEnv > 0 ? puertoEnv : 4000;

const app = crearAplicacion();
const servidor = app.listen(puerto, () => {
  console.info(`API de Feria Andina escuchando en puerto ${puerto}`);
});

async function cerrarOrdenadamente(senal: string): Promise<void> {
  console.info(`Recibida señal ${senal}, cerrando servidor...`);
  servidor.close(async () => {
    await poolDb.end();
    process.exit(0);
  });
}

process.on('SIGTERM', () => {
  void cerrarOrdenadamente('SIGTERM');
});

process.on('SIGINT', () => {
  void cerrarOrdenadamente('SIGINT');
});
