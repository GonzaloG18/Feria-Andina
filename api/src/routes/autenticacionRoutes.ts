import { Router } from 'express';
import {
  listarCuentasDemoHandler,
  loginCuentaDemoHandler,
  loginUsuarioHandler,
  obtenerPerfilHandler,
  registrarUsuarioHandler,
} from '../controllers/autenticacionController.js';
import { requerirAutenticacion } from '../middlewares/autenticacion.js';
import { crearLimitadorTasa } from '../middlewares/limitadorTasa.js';

export const autenticacionRouter = Router();

const limitadorAutenticacion = crearLimitadorTasa({
  ventanaMs: 60_000,
  maximoPeticiones: 30,
  mensajeError: 'Demasiados intentos de autenticación. Espera un minuto antes de reintentar.',
});

autenticacionRouter.get('/cuentas-demo', listarCuentasDemoHandler);
autenticacionRouter.get('/perfil', requerirAutenticacion, obtenerPerfilHandler);
autenticacionRouter.post('/registro', limitadorAutenticacion, registrarUsuarioHandler);
autenticacionRouter.post('/login', limitadorAutenticacion, loginUsuarioHandler);
autenticacionRouter.post('/login-demo', limitadorAutenticacion, loginCuentaDemoHandler);
