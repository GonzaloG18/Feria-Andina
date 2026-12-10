import { Router } from 'express';
import {
  cambiarEstadoPedidoHandler,
  crearPedidoHandler,
  listarPedidosHandler,
  obtenerPedidoPorIdHandler,
  obtenerResumenVentasHandler,
} from '../controllers/pedidoController.js';
import { requerirAutenticacion, requerirRol } from '../middlewares/autenticacion.js';
import { crearLimitadorTasa } from '../middlewares/limitadorTasa.js';
import {
  validarCambioEstadoPedido,
  validarCrearPedido,
  validarFiltrosPedidos,
} from '../validators/pedidoValidator.js';

export const pedidoRouter = Router();

const limitadorCompras = crearLimitadorTasa({
  ventanaMs: 60_000,
  maximoPeticiones: 30,
  mensajeError: 'Has realizado demasiadas operaciones de compra en poco tiempo. Espera un momento.',
});

pedidoRouter.use(requerirAutenticacion);

pedidoRouter.get('/', validarFiltrosPedidos, listarPedidosHandler);
pedidoRouter.get(
  '/resumen-ventas',
  requerirRol('cooperativa', 'administrador'),
  obtenerResumenVentasHandler,
);
pedidoRouter.get('/:id', obtenerPedidoPorIdHandler);
pedidoRouter.post(
  '/',
  requerirRol('comprador', 'administrador'),
  limitadorCompras,
  validarCrearPedido,
  crearPedidoHandler,
);
pedidoRouter.patch('/:id/estado', validarCambioEstadoPedido, cambiarEstadoPedidoHandler);
