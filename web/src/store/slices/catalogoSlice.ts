import { createAsyncThunk, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { ErrorHttp } from '../../services/httpCliente';
import { obtenerCatalogoPaginado } from '../../services/productoService';
import type { ProductoCatalogo, RespuestaCatalogoPaginado } from '../../types/dominio';

export type EstadoCargaCatalogo = 'idle' | 'loading' | 'succeeded' | 'failed';

export interface ArgumentosObtenerCatalogo {
  readonly cooperativaId: string;
  readonly pagina?: number;
  readonly urlBaseApi?: string;
}

export interface EstadoCatalogo {
  readonly productos: readonly ProductoCatalogo[];
  readonly paginaActual: number;
  readonly haySiguiente: boolean;
  readonly cooperativaIdActual: string | null;
  readonly requestIdActual: string | null;
  readonly estado: EstadoCargaCatalogo;
  readonly error: string | null;
}

const estadoInicial: EstadoCatalogo = {
  productos: [],
  paginaActual: 1,
  haySiguiente: false,
  cooperativaIdActual: null,
  requestIdActual: null,
  estado: 'idle',
  error: null,
};

/**
 * Thunk asíncrono que consulta `GET /productos?cooperativaId=<uuid>&pagina=<n>`.
 */
export const obtenerCatalogoProductos = createAsyncThunk<
  RespuestaCatalogoPaginado,
  ArgumentosObtenerCatalogo,
  { rejectValue: string }
>('catalogo/obtenerProductos', async (argumentos, thunkApi) => {
  const paginaSolicitada = argumentos.pagina ?? 1;
  try {
    return await obtenerCatalogoPaginado(
      argumentos.cooperativaId,
      paginaSolicitada,
      argumentos.urlBaseApi,
      thunkApi.signal,
    );
  } catch (error: unknown) {
    if (error instanceof ErrorHttp) {
      return thunkApi.rejectWithValue(error.message);
    }
    return thunkApi.rejectWithValue('No se pudo cargar el catálogo de la cooperativa.');
  }
});

const catalogoSlice = createSlice({
  name: 'catalogo',
  initialState: estadoInicial,
  reducers: {
    establecerPaginaCatalogo(state, action: PayloadAction<number>) {
      if (Number.isInteger(action.payload) && action.payload >= 1) {
        state.paginaActual = action.payload;
      }
    },
    reiniciarCatalogo() {
      return estadoInicial;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(obtenerCatalogoProductos.pending, (state, action) => {
        state.estado = 'loading';
        state.error = null;
        state.requestIdActual = action.meta.requestId;
        state.cooperativaIdActual = action.meta.arg.cooperativaId;
        state.paginaActual = action.meta.arg.pagina ?? 1;
      })
      .addCase(obtenerCatalogoProductos.fulfilled, (state, action) => {
        if (state.requestIdActual !== action.meta.requestId) {
          return;
        }
        state.estado = 'succeeded';
        state.productos = [...action.payload.productos];
        state.paginaActual = action.payload.paginacion.pagina;
        state.haySiguiente = action.payload.paginacion.haySiguiente;
        state.cooperativaIdActual = action.payload.paginacion.cooperativaId;
        state.requestIdActual = null;
        state.error = null;
      })
      .addCase(obtenerCatalogoProductos.rejected, (state, action) => {
        if (action.meta.aborted || state.requestIdActual !== action.meta.requestId) {
          return;
        }
        state.estado = 'failed';
        state.requestIdActual = null;
        state.error =
          action.payload ?? action.error.message ?? 'Error desconocido al cargar el catálogo.';
      });
  },
});

export const { establecerPaginaCatalogo, reiniciarCatalogo } = catalogoSlice.actions;

export const catalogoReducer = catalogoSlice.reducer;
