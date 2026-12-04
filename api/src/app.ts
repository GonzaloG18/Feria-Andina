import cors from 'cors';
import express, { type Request, type Response } from 'express';
import helmet from 'helmet';
import { manejadorErrores } from './middlewares/errores.js';
import { autenticacionRouter } from './routes/autenticacionRoutes.js';
import { cooperativaRouter } from './routes/cooperativaRoutes.js';
import { pedidoRouter } from './routes/pedidoRoutes.js';
import { productoRouter } from './routes/productoRoutes.js';

export function crearAplicacion() {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());

  const origenPermitido = process.env['CORS_ORIGIN'];
  app.use(
    cors({
      origin: origenPermitido ?? false,
      credentials: true,
    }),
  );

  app.use(express.json({ limit: '100kb' }));

  app.get('/', (_req: Request, res: Response) => {
    res.json({
      servicio: 'Feria Andina API',
      estado: 'ok',
      endpoints: ['/salud', '/cooperativas', '/productos', '/pedidos', '/autenticacion'],
    });
  });

  app.get('/salud', (_req: Request, res: Response) => {
    res.json({ estado: 'ok' });
  });

  app.use('/autenticacion', autenticacionRouter);
  app.use('/cooperativas', cooperativaRouter);
  app.use('/productos', productoRouter);
  app.use('/pedidos', pedidoRouter);

  app.use((_req: Request, res: Response) => {
    res.status(404).json({ error: 'Ruta no encontrada.' });
  });

  app.use(manejadorErrores);

  return app;
}
