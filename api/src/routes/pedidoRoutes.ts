import { Router } from 'express';
import {
  cambiarEstadoPedidoHandler,
  crearPedidoHandler,
  listarPedidosHandler,
  obtenerPedidoPorIdHandler,
} from '../controllers/pedidoController.js';
import { requerirAutenticacion, requerirRol } from '../middlewares/autenticacion.js';
import {
  validarCambioEstadoPedido,
  validarCrearPedido,
  validarFiltrosPedidos,
} from '../validators/pedidoValidator.js';

export const pedidoRouter = Router();

pedidoRouter.use(requerirAutenticacion);

pedidoRouter.get('/', validarFiltrosPedidos, listarPedidosHandler);
pedidoRouter.get('/:id', obtenerPedidoPorIdHandler);
pedidoRouter.post(
  '/',
  requerirRol('comprador', 'administrador'),
  validarCrearPedido,
  crearPedidoHandler,
);
pedidoRouter.patch('/:id/estado', validarCambioEstadoPedido, cambiarEstadoPedidoHandler);
