import { Router } from 'express';
import {
  actualizarProductoHandler,
  buscarProductosHandler,
  crearProductoHandler,
  eliminarProductoHandler,
  listarProductosHandler,
  obtenerProductoPorIdHandler,
} from '../controllers/productoController.js';
import {
  requerirAutenticacion,
  requerirCooperativa,
  requerirRol,
} from '../middlewares/autenticacion.js';
import {
  validarBusquedaProductos,
  validarConsultaProductos,
} from '../validators/productoValidator.js';

export const productoRouter = Router();

productoRouter.get('/', validarConsultaProductos, listarProductosHandler);
productoRouter.get('/buscar', validarBusquedaProductos, buscarProductosHandler);
productoRouter.get('/:id', obtenerProductoPorIdHandler);
productoRouter.post(
  '/',
  requerirAutenticacion,
  requerirRol('cooperativa', 'administrador'),
  requerirCooperativa,
  crearProductoHandler,
);
productoRouter.patch(
  '/:id',
  requerirAutenticacion,
  requerirRol('cooperativa', 'administrador'),
  requerirCooperativa,
  actualizarProductoHandler,
);
productoRouter.delete(
  '/:id',
  requerirAutenticacion,
  requerirRol('cooperativa', 'administrador'),
  requerirCooperativa,
  eliminarProductoHandler,
);
