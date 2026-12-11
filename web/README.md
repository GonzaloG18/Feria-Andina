# Feria Andina · Web (`/web`)

Frontend en React (`^18.3.1`), TypeScript estricto (`^5.6.3`), Redux Toolkit (`^2.3.0`), MUI (`^6.1.6`) y CSS Modules con identidad visual **Andino Terracota y Pizarra**.

## Estructura de módulos

```text
src/
├── __tests__/
│   ├── CarritoCompras.test.tsx     # Pruebas RTL de carrito (+ / −, tope de stock, total ARS en vivo y POST /pedidos con JWT)
│   ├── TarjetaProducto.test.tsx    # Pruebas RTL de TarjetaProducto (caso crítico "Sin stock") y Catalogo paginado
│   └── tiendaYServicios.test.ts    # Pruebas de store Redux Toolkit, catalogoSlice y cliente HTTP (node:test)
├── server/
│   ├── CatalogoServer.tsx          # React Server Component (RSC) asíncrono
│   └── servidorVistaPrevia.tsx     # Servidor SSR local opcional
├── client/
│   ├── main.tsx                    # Punto de entrada SPA: barra superior, navegación por rol y pie de página
│   ├── PantallaAcceso.tsx          # Acceso rápido demo (cooperativas/compradores) + login/registro manual
│   ├── BuscadorProductos.tsx       # Buscador transversal por nombre, cooperativa que lo ofrece y filtro "Solo en stock"
│   ├── Catalogo.tsx                # Catálogo paginado sincronizado con el stock del carrito
│   ├── TarjetaProducto.tsx         # Tarjeta con precio ARS ($), stock y controles rápidos de carrito
│   ├── CarritoCompras.tsx          # Carrito lateral con botones + / −, cálculo en centavos, vaciar y compra segura
│   ├── VistaMisPedidos.tsx         # Historial de compras del usuario y cancelación con restitución de stock
│   ├── PanelCooperativa.tsx        # Gestión cooperativa: Productos (ABM), Pedidos recibidos y Panel de ventas
│   ├── ProveedoresCliente.tsx      # Redux Provider + MUI ThemeProvider (paleta Terracota #9a3412 y Pizarra #1e293b)
│   └── FeriaAndinaApp.module.css   # Sistema visual Andino Terracota y Pizarra encapsulado
├── services/
│   ├── httpCliente.ts              # Cliente fetch tipado con soporte Bearer JWT y AbortSignal
│   ├── autenticacionService.ts     # Login, registro, cuentas demo y perfil
│   ├── cooperativaService.ts       # Listado de cooperativas activas
│   ├── productoService.ts          # Catálogo paginado y ABM de productos para cooperativas
│   └── pedidoService.ts            # Creación de pedidos, listado, cambio de estado y resumen de ventas
├── store/
│   ├── hooks.ts                    # Hooks tipados useAppDispatch y useAppSelector
│   ├── index.ts                    # crearStore() combinando producto, catalogo, carrito y sesion
│   └── slices/
│       ├── carritoSlice.ts         # Gestión de ítems (+ / −), tope de stock, cálculo en centavos y confirmarCompraCarrito
│       ├── sesionSlice.ts          # Sesión JWT autenticada en sessionStorage
│       ├── catalogoSlice.ts        # Carga paginada con cancelación de peticiones obsoletas
│       └── productoSlice.ts        # Slice base de productos
└── types/
    ├── cssModules.d.ts
    ├── dominio.ts
    └── viteEnv.d.ts
```

## Comandos

```bash
npm run dev        # Servidor Vite en http://127.0.0.1:5173 (proxy /api -> http://127.0.0.1:4000)
npm run build      # Compilación de producción hacia web/dist/
npm run typecheck  # Verificación estricta TypeScript (app + tests)
npm run lint       # ESLint 9 sin errores ni uso de any
npm test           # Vitest (React Testing Library) + node:test
```
