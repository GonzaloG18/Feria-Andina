# Feria Andina · Web (`/web`)

Frontend en React (`^18.3.1`), TypeScript estricto (`^5.6.3`), Redux Toolkit (`^2.3.0`) y MUI (`^6.1.6`).

## Arquitectura y separación RSC

El código separa estrictamente los **React Server Components** de los **Client Components** (`'use client'`):

```text
src/
├── __tests__/
│   ├── TarjetaProducto.test.tsx    # Pruebas RTL (Vitest + jsdom) para TarjetaProducto y Catalogo
│   └── tiendaYServicios.test.ts    # Pruebas de store Redux Toolkit, catalogoSlice y cliente HTTP
├── server/
│   ├── CatalogoServer.tsx          # RSC async: carga catálogo vía productoService
│   └── servidorVistaPrevia.tsx     # Servidor SSR local para vista previa en http://localhost:3000
├── client/
│   ├── Catalogo.tsx                # 'use client': vista paginada conectada con useAppSelector/useAppDispatch
│   ├── Catalogo.module.css         # Estilos CSS Modules del contenedor y paginación
│   ├── TarjetaProducto.tsx         # 'use client': tarjeta tipada con formato ARS ($) y "Sin stock"
│   ├── TarjetaProducto.module.css  # Estilos CSS Modules de cada tarjeta de producto
│   ├── ProveedoresCliente.tsx      # 'use client': Redux Provider + MUI ThemeProvider + CssBaseline
│   └── ListaProductosCliente.tsx   # 'use client': consume y sincroniza store con MUI Grid2/Card
├── services/
│   ├── httpCliente.ts              # Cliente fetch nativo tipado (ErrorHttp, solicitarJson)
│   ├── productoService.ts          # obtenerCatalogoPaginado(), listarProductos(), obtenerProducto()
│   └── pedidoService.ts            # listarPedidos(), obtenerPedido(), crearPedido(), actualizarEstadoPedido()
├── store/
│   ├── hooks.ts                    # Hooks tipados useAppDispatch y useAppSelector
│   ├── index.ts                    # crearStore(), RootState, AppDispatch
│   └── slices/
│       ├── catalogoSlice.ts        # Slice catalogo (idle | loading | succeeded | failed) + thunk paginado
│       └── productoSlice.ts        # Slice de producto + thunk cargarProductos
└── types/
    ├── cssModules.d.ts             # Declaración tipada para *.module.css
    └── dominio.ts                  # Tipos estrictos del dominio en español
```

## Convenciones clave en `/web`

- **Límite RSC / Cliente:**
  - Los componentes bajo `src/server/` no importan hooks de React, Redux ni componentes interactivos de MUI; obtienen datos mediante `src/services/` y delegan la renderización interactiva a `src/client/`.
  - `ProveedoresCliente.tsx` encapsula `Provider` de Redux Toolkit y `ThemeProvider` + `CssBaseline` de MUI bajo `'use client'`.
- **Servicios HTTP compatibles:**
  - `src/services/httpCliente.ts` utiliza `fetch` nativo (disponible tanto en navegador como en Node `>= 22` para RSC) sin dependencias externas y sin referencias al global `process`, manteniendo compatibilidad con `lib: ["DOM", "DOM.Iterable", "ES2022"]`.
  - Respeta `exactOptionalPropertyTypes: true` y `noUncheckedIndexedAccess: true`.
- **Estado global:**
  - `productoSlice.ts` expone el *thunk* `cargarProductos` (`createAsyncThunk`) conectado a `productoService.ts` y propaga `AbortSignal` para cancelar peticiones si el componente se desmonta.

## Scripts

```bash
npm run dev        # Levanta servidor Vite interactivo en http://localhost:5173
npm run typecheck  # tsc --noEmit (código app + suites de pruebas)
npm run lint       # eslint src (ESLint 9 + typescript-eslint)
npm test           # Ejecuta Vitest + React Testing Library y suite node --test
```
