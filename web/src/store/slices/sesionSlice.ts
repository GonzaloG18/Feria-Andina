import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import {
  iniciarSesion,
  iniciarSesionDemo,
  registrarCuenta,
  type RespuestaLogin,
  type SolicitudRegistroCuenta,
} from '../../services/autenticacionService';
import { ErrorHttp } from '../../services/httpCliente';
import type { UsuarioPublico } from '../../types/dominio';

export type EstadoAutenticacion = 'idle' | 'loading' | 'authenticated' | 'failed';

export interface EstadoSesion {
  readonly usuario: UsuarioPublico | null;
  readonly token: string | null;
  readonly estado: EstadoAutenticacion;
  readonly error: string | null;
}

const CLAVE_STORAGE_SESION = 'feria_andina_sesion_v1';

function leerSesionGuardada(): Pick<EstadoSesion, 'usuario' | 'token'> {
  if (typeof window === 'undefined' || !window.sessionStorage) {
    return { usuario: null, token: null };
  }

  try {
    const crudo = window.sessionStorage.getItem(CLAVE_STORAGE_SESION);
    if (!crudo) {
      return { usuario: null, token: null };
    }
    const parseado: unknown = JSON.parse(crudo);
    if (typeof parseado !== 'object' || parseado === null || Array.isArray(parseado)) {
      return { usuario: null, token: null };
    }
    const reg = parseado as Record<string, unknown>;
    const token = typeof reg['token'] === 'string' && reg['token'].trim() ? reg['token'] : null;
    const usrRaw = reg['usuario'];
    if (!token || typeof usrRaw !== 'object' || usrRaw === null || Array.isArray(usrRaw)) {
      return { usuario: null, token: null };
    }
    const u = usrRaw as Record<string, unknown>;
    if (
      typeof u['id'] !== 'string' ||
      typeof u['correo'] !== 'string' ||
      typeof u['nombre'] !== 'string' ||
      (u['rol'] !== 'comprador' && u['rol'] !== 'cooperativa' && u['rol'] !== 'administrador')
    ) {
      return { usuario: null, token: null };
    }
    return {
      token,
      usuario: {
        id: u['id'],
        correo: u['correo'],
        nombre: u['nombre'],
        rol: u['rol'],
        cooperativaId: typeof u['cooperativaId'] === 'string' ? u['cooperativaId'] : null,
      },
    };
  } catch {
    return { usuario: null, token: null };
  }
}

function persistirSesionNavegador(sesion: RespuestaLogin | null): void {
  if (typeof window === 'undefined' || !window.sessionStorage) {
    return;
  }
  try {
    if (!sesion) {
      window.sessionStorage.removeItem(CLAVE_STORAGE_SESION);
    } else {
      window.sessionStorage.setItem(CLAVE_STORAGE_SESION, JSON.stringify(sesion));
    }
  } catch {
    // Ignorar si sessionStorage está restringido
  }
}

const recuperada = leerSesionGuardada();

const estadoInicial: EstadoSesion = {
  usuario: recuperada.usuario,
  token: recuperada.token,
  estado: recuperada.token && recuperada.usuario ? 'authenticated' : 'idle',
  error: null,
};

export const iniciarSesionThunk = createAsyncThunk<
  RespuestaLogin,
  { readonly correo: string; readonly contrasena: string; readonly urlBaseApi?: string },
  { rejectValue: string }
>('sesion/iniciarSesion', async (argumentos, thunkApi) => {
  try {
    const resultado = await iniciarSesion(
      argumentos.correo,
      argumentos.contrasena,
      argumentos.urlBaseApi,
    );
    persistirSesionNavegador(resultado);
    return resultado;
  } catch (error: unknown) {
    if (error instanceof ErrorHttp) {
      return thunkApi.rejectWithValue(error.message);
    }
    return thunkApi.rejectWithValue('No se pudo iniciar sesión. Verifica la conexión con la API.');
  }
});

export const iniciarSesionDemoThunk = createAsyncThunk<
  RespuestaLogin,
  { readonly correo: string; readonly urlBaseApi?: string },
  { rejectValue: string }
>('sesion/iniciarSesionDemo', async (argumentos, thunkApi) => {
  try {
    const resultado = await iniciarSesionDemo(argumentos.correo, argumentos.urlBaseApi);
    persistirSesionNavegador(resultado);
    return resultado;
  } catch (error: unknown) {
    if (error instanceof ErrorHttp) {
      return thunkApi.rejectWithValue(error.message);
    }
    return thunkApi.rejectWithValue('No se pudo ingresar con la cuenta rápida.');
  }
});

export const registrarYAutenticarThunk = createAsyncThunk<
  RespuestaLogin,
  { readonly datos: SolicitudRegistroCuenta; readonly urlBaseApi?: string },
  { rejectValue: string }
>('sesion/registrarYAutenticar', async (argumentos, thunkApi) => {
  try {
    await registrarCuenta(argumentos.datos, argumentos.urlBaseApi);
    const resultado = await iniciarSesion(
      argumentos.datos.correo,
      argumentos.datos.contrasena,
      argumentos.urlBaseApi,
    );
    persistirSesionNavegador(resultado);
    return resultado;
  } catch (error: unknown) {
    if (error instanceof ErrorHttp) {
      return thunkApi.rejectWithValue(error.message);
    }
    return thunkApi.rejectWithValue('No se pudo completar el registro de la cuenta.');
  }
});

const sesionSlice = createSlice({
  name: 'sesion',
  initialState: estadoInicial,
  reducers: {
    cerrarSesion(state) {
      persistirSesionNavegador(null);
      state.usuario = null;
      state.token = null;
      state.estado = 'idle';
      state.error = null;
    },
    limpiarErrorSesion(state) {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    for (const thunk of [iniciarSesionThunk, iniciarSesionDemoThunk, registrarYAutenticarThunk]) {
      builder
        .addCase(thunk.pending, (state) => {
          state.estado = 'loading';
          state.error = null;
        })
        .addCase(thunk.fulfilled, (state, action) => {
          state.usuario = action.payload.usuario;
          state.token = action.payload.token;
          state.estado = 'authenticated';
          state.error = null;
        })
        .addCase(thunk.rejected, (state, action) => {
          state.estado = 'failed';
          state.error = action.payload ?? action.error.message ?? 'Error de autenticación.';
        });
    }
  },
});

export const { cerrarSesion, limpiarErrorSesion } = sesionSlice.actions;

export const sesionReducer = sesionSlice.reducer;
