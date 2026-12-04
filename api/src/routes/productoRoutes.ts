import { Router } from 'express';
import {
  crearProductoHandler,
  listarProductosHandler,
  obtenerProductoPorIdHandler,
} from '../controllers/productoController.js';
import {
  requerirAutenticacion,
  requerirCooperativa,
  requerirRol,
} from '../middlewares/autenticacion.js';
import { validarConsultaProductos } from '../validators/productoValidator.js';

export const productoRouter = Router();

productoRouter.get('/', validarConsultaProductos, listarProductosHandler);
productoRouter.get('/:id', obtenerProductoPorIdHandler);
productoRouter.post(
  '/',
  requerirAutenticacion,
  requerirRol('cooperativa', 'administrador'),
  requerirCooperativa,
  crearProductoHandler,
);
