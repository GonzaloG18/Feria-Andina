import { defineConfig } from 'vite';

const URL_API_LOCAL = process.env['API_URL'] ?? 'http://127.0.0.1:4000';
const COOP_1 = '11111111-1111-4111-8111-111111111111';
const COOP_2 = '22222222-2222-4222-8222-222222222222';
const PATRON_UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const SEMILLA_LOCAL_COOP_1 = [
  { id: 'p-101', nombre: 'Quinua Real Orgánica (1 kg)', precio: 3200, stock: 45, cooperativaId: COOP_1 },
  { id: 'p-102', nombre: 'Miel Pura de Queñua (500 g)', precio: 4500, stock: 0, cooperativaId: COOP_1 },
  { id: 'p-103', nombre: 'Harina de Maíz Morado', precio: 2800, stock: 18, cooperativaId: COOP_1 },
  { id: 'p-104', nombre: 'Charqui de Llama Tradicional', precio: 9500, stock: 7, cooperativaId: COOP_1 },
  { id: 'p-105', nombre: 'Papas Andinas Multicolor (2 kg)', precio: 3900, stock: 30, cooperativaId: COOP_1 },
  { id: 'p-106', nombre: 'Queso de Cabra Estacionado', precio: 7400, stock: 0, cooperativaId: COOP_1 },
  { id: 'p-107', nombre: 'Amaranto Inflado Agroecológico', precio: 2100, stock: 25, cooperativaId: COOP_1 },
  { id: 'p-108', nombre: 'Sal Rosada de Salinas Grandes', precio: 1650, stock: 60, cooperativaId: COOP_1 },
  { id: 'p-109', nombre: 'Dulce de Cayote Artesanal', precio: 4200, stock: 14, cooperativaId: COOP_1 },
  { id: 'p-110', nombre: 'Hierbas Serranas Digestivas', precio: 1900, stock: 32, cooperativaId: COOP_1 },
  { id: 'p-111', nombre: 'Porotos Pallares Seleccionados', precio: 3100, stock: 22, cooperativaId: COOP_1 },
  { id: 'p-112', nombre: 'Manta Tejida en Telar', precio: 24500, stock: 4, cooperativaId: COOP_1 },
  { id: 'p-113', nombre: 'Chullo de Fibra de Alpaca', precio: 11200, stock: 9, cooperativaId: COOP_1 },
  { id: 'p-114', nombre: 'Aceite de Nuez Prensado en Frío', precio: 8900, stock: 0, cooperativaId: COOP_1 },
  { id: 'p-115', nombre: 'Harina de Algarroba Blanca', precio: 3400, stock: 16, cooperativaId: COOP_1 },
  { id: 'p-116', nombre: 'Arrope de Chañar (250 ml)', precio: 5300, stock: 11, cooperativaId: COOP_1 },
  { id: 'p-117', nombre: 'Tomate Deshidratado al Sol', precio: 4600, stock: 20, cooperativaId: COOP_1 },
  { id: 'p-118', nombre: 'Pimentón Dulce de Cachi', precio: 3750, stock: 27, cooperativaId: COOP_1 },
  { id: 'p-119', nombre: 'Comino en Grano de los Valles', precio: 2950, stock: 19, cooperativaId: COOP_1 },
  { id: 'p-120', nombre: 'Nueces Mariposa Extra Blancas', precio: 8200, stock: 13, cooperativaId: COOP_1 },
  { id: 'p-121', nombre: 'Pasas de Uva Torrontés', precio: 3600, stock: 15, cooperativaId: COOP_1 },
  { id: 'p-122', nombre: 'Tejido Aguayo Tradicional', precio: 31000, stock: 0, cooperativaId: COOP_1 },
];

const SEMILLA_LOCAL_COOP_2 = [
  { id: 'p-201', nombre: 'Café de Altura Tostado (500 g)', precio: 6800, stock: 28, cooperativaId: COOP_2 },
  { id: 'p-202', nombre: 'Cacao Puro de Monte', precio: 7900, stock: 0, cooperativaId: COOP_2 },
  { id: 'p-203', nombre: 'Mermelada de Mango de Yungas', precio: 4100, stock: 12, cooperativaId: COOP_2 },
];

/**
 * En desarrollo (`vite dev`), reenvía `/api/*` a Express en el puerto 4000.
 * Solo si PostgreSQL local aún no está configurado en Express (HTTP 500 o API apagada),
 * responde con semilla de desarrollo para no bloquear la prueba visual con 502.
 * En `vite build` (producción) este plugin de servidor no forma parte del bundle.
 */
const puenteApiDesarrollo = {
  name: 'feria-andina-api-dev-bridge',
  configureServer(server) {
    server.middlewares.use('/api/productos', async (req, res) => {
      const sufijoUrl = req.url ?? '';
      try {
        const respuestaReal = await fetch(`${URL_API_LOCAL}/productos${sufijoUrl}`);
        if (respuestaReal.status < 500) {
          const cuerpo = await respuestaReal.text();
          res.statusCode = respuestaReal.status;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(cuerpo);
          return;
        }
      } catch {
        // Si Express no está levantado o sin PostgreSQL local, usa respaldo local de desarrollo.
      }

      const url = new URL(sufijoUrl, 'http://127.0.0.1:5173');
      const coopRaw = (url.searchParams.get('cooperativaId') ?? '').trim().toLowerCase();
      const paginaRaw = url.searchParams.get('pagina') ?? '1';

      if (!PATRON_UUID.test(coopRaw) || !/^[1-9]\d*$/.test(paginaRaw)) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ error: 'Parámetros de consulta inválidos.' }));
        return;
      }

      const pagina = Number(paginaRaw);
      const fuente =
        coopRaw === COOP_1 ? SEMILLA_LOCAL_COOP_1 : coopRaw === COOP_2 ? SEMILLA_LOCAL_COOP_2 : [];
      const inicio = (pagina - 1) * 20;
      const productos = fuente.slice(inicio, inicio + 20);
      const haySiguiente = fuente.length > inicio + 20;

      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(
        JSON.stringify({
          productos,
          paginacion: {
            cooperativaId: coopRaw,
            pagina,
            porPagina: 20,
            cantidad: productos.length,
            haySiguiente,
          },
        }),
      );
    });
  },
};

export default defineConfig({
  plugins: [puenteApiDesarrollo],
  server: {
    host: '127.0.0.1',
    port: 5173,
    proxy: {
      '/api': {
        target: URL_API_LOCAL,
        changeOrigin: true,
        rewrite: (ruta) => ruta.replace(/^\/api/, ''),
      },
    },
  },
});
