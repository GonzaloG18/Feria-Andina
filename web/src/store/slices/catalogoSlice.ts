import { createAsyncThunk, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { ErrorHttp } from '../../services/httpCliente';
import { obtenerCatalogoPaginado } from '../../services/productoService';
import type { ProductoCatalogo, RespuestaCatalogoPaginado } from '../../types/dominio';

export type EstadoCargaCatalogo = 'idle' | 'loading' | 'succeeded' | 'failed';

export interface ArgumentosObtenerCatalogo {
  readonly cooperativaId: number;
  readonly pagina?: number;
  readonly urlBaseApi?: string;
}

export interface EstadoCatalogo {
  readonly productos: readonly ProductoCatalogo[];
  readonly paginaActual: number;
  readonly cooperativaIdActual: number | null;
  readonly estado: EstadoCargaCatalogo;
  readonly error: string | null;
}

const estadoInicial: EstadoCatalogo = {
  productos: [],
  paginaActual: 1,
  cooperativaIdActual: null,
  estado: 'idle',
  error: null,
};

/**
 * Thunk asíncrono que consulta `GET /productos?cooperativaId=X&pagina=Y`.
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
        state.cooperativaIdActual = action.meta.arg.cooperativaId;
        state.paginaActual = action.meta.arg.pagina ?? 1;
      })
      .addCase(obtenerCatalogoProductos.fulfilled, (state, action) => {
        state.estado = 'succeeded';
        state.productos = [...action.payload.productos];
        state.paginaActual = action.payload.paginacion.pagina;
        state.cooperativaIdActual = action.payload.paginacion.cooperativaId;
        state.error = null;
      })
      .addCase(obtenerCatalogoProductos.rejected, (state, action) => {
        if (action.meta.aborted) {
          // Petición cancelada a propósito (cambio de cooperativa o desmontaje): no es un error.
          return;
        }
        state.estado = 'failed';
        state.error =
          action.payload ?? action.error.message ?? 'Error desconocido al cargar el catálogo.';
      });
  },
});

export const { establecerPaginaCatalogo, reiniciarCatalogo } = catalogoSlice.actions;

export const catalogoReducer = catalogoSlice.reducer;
