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
      main: '#9a3412',
      dark: '#7c2d12',
      light: '#c2410c',
    },
    secondary: {
      main: '#1e293b',
      dark: '#0f172a',
      light: '#334155',
    },
    background: {
      default: '#faf6f0',
      paper: '#ffffff',
    },
  },
  typography: {
    fontFamily: '"Inter", "Segoe UI", system-ui, -apple-system, sans-serif',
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
