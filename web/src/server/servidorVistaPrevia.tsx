import { createServer } from 'node:http';
import { renderToString } from 'react-dom/server';
import { listarProductos } from '../services/productoService';
import type { Producto } from '../types/dominio';
import { CatalogoServer } from './CatalogoServer';

const PUERTO_WEB = Number(process.env['WEB_PORT'] ?? '3000');
const URL_API = process.env['API_URL'] ?? 'http://127.0.0.1:4000';

const PRODUCTOS_DEMOSTRACION: readonly Producto[] = [
  {
    id: 'prod-quinua-01',
    cooperativaId: 'Coop. Puna Norte',
    nombre: 'Quinua Real Orgánica',
    descripcion: 'Grano entero lavado y seleccionado de cultivo agroecológico a 3.800 msnm.',
    precioUnitario: 3200,
    stock: 45,
    unidad: 'kg',
  },
  {
    id: 'prod-cafe-02',
    cooperativaId: 'Coop. Valle de Yungas',
    nombre: 'Café de Altura Tostado',
    descripcion: 'Variedad arábica cultivada bajo sombra con notas de cacao y panela.',
    precioUnitario: 6800,
    stock: 28,
    unidad: 'bolsa 500g',
  },
  {
    id: 'prod-miel-03',
    cooperativaId: 'Coop. Quebrada Viva',
    nombre: 'Miel Pura de Queñua',
    descripcion: 'Cosecha artesanal multifloral sin pasteurizar de colmenas altoandinas.',
    precioUnitario: 4500,
    stock: 19,
    unidad: 'frasco 500g',
  },
  {
    id: 'prod-tejido-04',
    cooperativaId: 'Coop. Tejedoras del Sur',
    nombre: 'Manta Tejida en Telar',
    descripcion: 'Fibra natural teñida con tintes vegetales de cochinilla, molle y nogal.',
    precioUnitario: 24500,
    stock: 8,
    unidad: 'unidad',
  },
];

async function verificarEstadoApi(): Promise<boolean> {
  try {
    const respuesta = await fetch(`${URL_API}/salud`);
    return respuesta.ok;
  } catch {
    return false;
  }
}

async function obtenerDatosVistaPrevia(): Promise<{
  readonly productos: readonly Producto[];
  readonly avisoEstado: string;
}> {
  const apiActiva = await verificarEstadoApi();

  if (apiActiva) {
    try {
      const productosReales = await listarProductos(URL_API);
      return {
        productos: productosReales,
        avisoEstado: `API conectada en ${URL_API} · Mostrando ${productosReales.length} productos desde PostgreSQL.`,
      };
    } catch {
      return {
        productos: PRODUCTOS_DEMOSTRACION,
        avisoEstado: `API Express activa en ${URL_API} (/salud OK) · Mostrando catálogo de demostración (PostgreSQL aún no configurado).`,
      };
    }
  }

  return {
    productos: PRODUCTOS_DEMOSTRACION,
    avisoEstado: 'Modo vista previa local · Mostrando catálogo de demostración.',
  };
}

const servidor = createServer(async (req, res) => {
  if (req.url !== '/' && req.url !== '/index.html') {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Ruta no encontrada');
    return;
  }

  try {
    const { productos, avisoEstado } = await obtenerDatosVistaPrevia();
    const elemento = await CatalogoServer({ productos, avisoEstado });
    const htmlContenido = renderToString(elemento);

    const documentoHtml = `<!DOCTYPE html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Feria Andina · Catálogo de Cooperativas</title>
  </head>
  <body>
    <div id="root">${htmlContenido}</div>
  </body>
</html>`;

    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(documentoHtml);
  } catch (error: unknown) {
    const detalle = error instanceof Error ? error.message : 'Error al renderizar vista previa';
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(detalle);
  }
});

servidor.listen(PUERTO_WEB, '127.0.0.1', () => {
  console.info(`Vista previa de Feria Andina Web disponible en http://localhost:${PUERTO_WEB}`);
});
