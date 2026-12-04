import { Router } from 'express';
import {
  loginUsuarioHandler,
  registrarUsuarioHandler,
} from '../controllers/autenticacionController.js';

export const autenticacionRouter = Router();

autenticacionRouter.post('/registro', registrarUsuarioHandler);
autenticacionRouter.post('/login', loginUsuarioHandler);
