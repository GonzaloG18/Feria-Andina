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

export const productoRouter = Router();

productoRouter.get('/', listarProductosHandler);
productoRouter.get('/:id', obtenerProductoPorIdHandler);
productoRouter.post(
  '/',
  requerirAutenticacion,
  requerirRol('cooperativa', 'administrador'),
  requerirCooperativa,
  crearProductoHandler,
);
