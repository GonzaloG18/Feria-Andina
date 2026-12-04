'use client';

import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Box, Card, CardContent, Chip, Divider, Grid2, Typography } from '@mui/material';
import type { AppDispatch, RootState } from '../store';
import { establecerProductos } from '../store/slices/productoSlice';
import type { Producto } from '../types/dominio';

interface ListaProductosClienteProps {
  readonly productosIniciales: readonly Producto[];
}

export function ListaProductosCliente({ productosIniciales }: ListaProductosClienteProps) {
  const dispatch = useDispatch<AppDispatch>();
  const productos = useSelector((state: RootState) => state.producto.lista);

  useEffect(() => {
    dispatch(establecerProductos(productosIniciales));
  }, [dispatch, productosIniciales]);

  return (
    <Grid2 container spacing={3}>
      {productos.map((producto) => (
        <Grid2 key={producto.id} size={{ xs: 12, sm: 6, md: 4 }}>
          <Card variant="outlined" sx={{ height: '100%', borderRadius: 2 }}>
            <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1 }}>
                <Typography variant="h6" component="h2" sx={{ fontWeight: 600 }}>
                  {producto.nombre}
                </Typography>
                <Chip
                  label={`Stock: ${producto.stock} ${producto.unidad}`}
                  size="small"
                  color="primary"
                  variant="outlined"
                />
              </Box>
              <Typography variant="body2" color="text.secondary">
                {producto.descripcion}
              </Typography>
              <Divider />
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Typography variant="caption" color="text.secondary">
                  Cooperativa: {producto.cooperativaId}
                </Typography>
                <Typography variant="subtitle1" color="secondary.main" sx={{ fontWeight: 700 }}>
                  ${producto.precioUnitario} / {producto.unidad}
                </Typography>
              </Box>
            </CardContent>
          </Card>
        </Grid2>
      ))}
    </Grid2>
  );
}
