'use client';

import { useMemo, type ReactNode } from 'react';
import { Provider } from 'react-redux';
import { CssBaseline, ThemeProvider, createTheme } from '@mui/material';
import { crearStore } from '../store';
import type { Producto } from '../types/dominio';

const temaFeriaAndina = createTheme({
  palette: {
    mode: 'light',
    primary: {
      main: '#2e5a36',
    },
    secondary: {
      main: '#b85c38',
    },
    background: {
      default: '#f8f6f1',
      paper: '#ffffff',
    },
  },
});

interface ProveedoresClienteProps {
  readonly children: ReactNode;
  readonly productosIniciales?: readonly Producto[];
}

export function ProveedoresCliente({ children, productosIniciales }: ProveedoresClienteProps) {
  const store = useMemo(() => crearStore(productosIniciales), [productosIniciales]);

  return (
    <Provider store={store}>
      <ThemeProvider theme={temaFeriaAndina}>
        <CssBaseline />
        {children}
      </ThemeProvider>
    </Provider>
  );
}
