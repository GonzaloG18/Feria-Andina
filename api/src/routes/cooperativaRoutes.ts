import { Router } from 'express';
import {
  crearCooperativaHandler,
  listarCooperativasHandler,
  obtenerCooperativaPorIdHandler,
} from '../controllers/cooperativaController.js';
import { requerirAutenticacion, requerirRol } from '../middlewares/autenticacion.js';

export const cooperativaRouter = Router();

cooperativaRouter.get('/', listarCooperativasHandler);
cooperativaRouter.get('/:id', obtenerCooperativaPorIdHandler);
cooperativaRouter.post(
  '/',
  requerirAutenticacion,
  requerirRol('administrador'),
  crearCooperativaHandler,
);
