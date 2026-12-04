# Bitácora M3 · Catálogo de Feria Andina

## Herramienta usada
- **Asistente de IA:** Google Antigravity (integrado con Visual Studio Code y reglas activas en `AGENTS.md`).
- **Prompts utilizados:** Prompt encadenado de 2 etapas (Backend Express + PostgreSQL + Vitest/Supertest en `/api` y Frontend React + TypeScript + Redux Toolkit + CSS Modules + React Testing Library en `/web`) solicitando código de producción, tests automatizados y documentación sincronizada en conjunto.

## Decisiones sobre el código de la IA

### 1. Proyección SQL de columnas en `productoService.ts` (`GET /productos`)
- **Decisión:** 🟡 ajustar
- **Por qué:** Si bien el código generado evitó correctamente `SELECT *`, usó consultas parametrizadas (`$1, $2, $3` sin interpolación de strings) y validó `cooperativaId >= 1` y `pagina >= 1` antes de calcular el `OFFSET`, la consulta inicial escribía `SELECT id, nombre, precio, stock, cooperativa_id`. Al contrastarla con el modelo físico de datos del proyecto (`docs/api-pedidos.md` y el resto de `productoService.ts`), la columna real en PostgreSQL es `precio_unitario`, por lo que al conectarse a la base real habría arrojado `column "precio" does not exist`.
- **Qué cambié:** Ajusté la consulta en `api/src/services/productoService.ts` a `SELECT id, nombre, precio_unitario AS precio, stock, cooperativa_id` para respetar tanto el esquema físico de PostgreSQL como el contrato JSON requerido por el frontend, y sumé `expect(sqlEjecutado).not.toContain('SELECT *')` en `productosCatalogo.spec.ts`.

### 2. Cancelación de peticiones en vuelo en `Catalogo.tsx` y `catalogoSlice.ts`
- **Decisión:** 🟡 ajustar
- **Por qué:** El tipado de `catalogoSlice.ts` (`'idle' | 'loading' | 'succeeded' | 'failed'`) y el uso exclusivo de `useAppSelector` / `useAppDispatch` con `key={producto.id}` en `Catalogo.tsx` eran correctos y sin ningún `any`, pero el `useEffect` despachaba `void dispatch(obtenerCatalogoProductos(...))` sin abortar la petición en curso al cambiar rápidamente de cooperativa o desmontar el componente, lo que podía provocar una condición de carrera o pasar `estado` a `'failed'` ante una cancelación intencional.
- **Qué cambié:** Guardé la promesa despachada en `Catalogo.tsx` devolviendo `() => { peticion.abort(); }` en la limpieza del `useEffect`, e incorporé la guarda `if (action.meta.aborted) return;` dentro de `obtenerCatalogoProductos.rejected` en `catalogoSlice.ts`.

### 3. Queries accesibles y mock de `fetch` en `TarjetaProducto.test.tsx`
- **Decisión:** 🟡 ajustar *(queries de Testing Library 🟢 aceptadas; mock de red ajustado)*
- **Por qué:** Las consultas en `TarjetaProducto.test.tsx` ya cumplían con buenas prácticas de accesibilidad usando `screen.getByRole('article')`, `screen.getByRole('heading', { name: ..., level: 3 })` y `screen.getByText(...)` (sin ningún `getByTestId` ni `data-testid`), pero la simulación de `globalThis.fetch` usaba una reasignación manual con doble casteo `as unknown as typeof fetch`.
- **Qué cambié:** Mantuve intactas todas las queries por rol y texto y reemplacé la reasignación manual de `fetch` por `vi.spyOn(globalThis, 'fetch').mockResolvedValue(...)` junto con `vi.restoreAllMocks()` en `afterEach`, eliminando el doble casteo.

## Prueba de los tests
- **Qué rompí a propósito:** En `web/src/client/TarjetaProducto.tsx` cambié la condición `const agotado = producto.stock === 0;` por `const agotado = producto.stock < 0;`, haciendo que un producto con `stock: 0` renderizara `<span class="_etiquetaStock_26c6d2">Stock disponible: 0</span>` en lugar de `Sin stock`.
- **Qué test falló:** Al ejecutar `npx vitest run` en `/web`, fallaron inmediatamente **2 tests** en `src/__tests__/TarjetaProducto.test.tsx` con código de salida `1`:
  1. `TarjetaProducto (React Testing Library) > muestra exactamente el texto "Sin stock" en el caso crítico donde stock === 0` (línea 50)
  2. `Catalogo conectado a Redux Toolkit (useAppSelector / useAppDispatch) > renderiza estados de carga y tarjetas de productos al resolver GET /productos?cooperativaId=X&pagina=Y` (línea 88)
  Ambos arrojaron `TestingLibraryElementError: Unable to find an element with the text: Sin stock`, confirmando que la suite detecta regresiones reales en la regla crítica de agotamiento de stock. Luego restauré `producto.stock === 0` y los 3 tests volvieron a pasar en verde.

## Lo que sumaría al AGENTS.md
- Prohibir explícitamente `SELECT *` en consultas SQL; exigir proyectar siempre las columnas exactas requeridas por el contrato del endpoint verificando que coincidan con los nombres físicos del esquema (usando `AS` cuando el contrato JSON difiera).
- Exigir que en React Testing Library se prioricen consultas accesibles (`getByRole`, `getByText`) en lugar de `getByTestId`, y prohibir tanto `any` como dobles casteos forzados (`as unknown as ...`) en slices y tests (preferir `vi.spyOn`).
- Exigir que toda paginación valide límites inferiores estrictos (`pagina >= 1`, entero positivo) antes de calcular el `OFFSET`, y que todo `useEffect` que despache un `createAsyncThunk` cancele la petición en su función de limpieza (`abort()`).

## Decisiones descartadas (🔴 descartar)

### 4. Uso de `data-testid` / `getByTestId` y datos de precio desde el cliente
- **Decisión:** 🔴 descartar
- **Por qué:** Durante la iteración de pruebas y contratos, se descartaron dos propuestas habituales de la IA:
  1. Agregar atributos `data-testid` en `TarjetaProducto.tsx` para facilitar los selectores de tests, ya que acopla las pruebas a detalles internos y oculta problemas de accesibilidad.
  2. Aceptar `precioUnitario` o `compradorId` dentro del *request body* de `POST /pedidos`, lo cual abriría una vulnerabilidad crítica de manipulación de precios e suplantación de identidad (IDOR).
- **Verificación:** Se mantuvo `getByRole` / `getByText` en `TarjetaProducto.test.tsx` (verificado con `npm test` en `/web`) y en `pedidoService.ts` se obtiene `compradorId` exclusivamente de `req.usuario` y los precios directamente desde PostgreSQL bajo `SELECT ... FOR UPDATE` (verificado en `pedidos.integracion.spec.ts`).

---

## Medición de impacto del uso de IA

Registro comparativo de 5 tareas reales del proyecto ejecutadas con Google Antigravity + `AGENTS.md`:

| # | Tarea | Tiempo estimado sin IA | Tiempo real con IA | Calidad inicial | Retrabajo necesario | Verificación aplicada |
| :-: | :--- | :---: | :---: | :--- | :--- | :--- |
| 1 | Diseño iterativo de `docs/api-pedidos.md` (4 pasos) | ~120 min | ~20 min | Alta (contrato completo) | Bajo (unificar formato `{ error }` y regla de 1 cooperativa por pedido) | Revisión cruzada con `httpCliente.ts` y `dominio.ts` |
| 2 | Implementación `POST /pedidos` transaccional + tests integración | ~180 min | ~30 min | Media-Alta | Medio (ajustar casos borde de stock 1, 2 y 3 y bloqueo `FOR UPDATE`) | `npm test` en `/api` con PGlite + Supertest |
| 3 | Endpoint `GET /productos` paginado + `productosCatalogo.spec.ts` | ~90 min | ~15 min | Media | Medio (corregir columna `precio` -> `precio_unitario AS precio`) | `npm run typecheck`, `lint` y `vitest run` |
| 4 | Frontend `Catalogo.tsx`, `TarjetaProducto.tsx`, `catalogoSlice.ts` + RTL | ~150 min | ~25 min | Media-Alta | Medio (agregar `abort()` en `useEffect` y cambiar mock `fetch` a `vi.spyOn`) | `npm test` en `/web` + prueba de mutación (`stock === 0`) |
| 5 | Refactor DRY (`leerCuerpoObjeto`) + CI (`ci.yml`) y `openapi.yaml` | ~90 min | ~10 min | Alta | Bajo (verificar rutas y versión Node 22) | `npm test` sin modificar tests existentes + GitHub Actions |

### Conclusión sobre el impacto
El uso de IA guiado por `AGENTS.md` y skills específicos redujo el tiempo de implementación de forma notable (especialmente en boilerplate de TypeScript estricto, documentación sincronizada y armado de suites de tests), pero **no eliminó la necesidad de revisión técnica**. Casi todo el retrabajo se concentró en desajustes sutiles con el esquema físico real de PostgreSQL (`precio_unitario`), manejo de ciclo de vida en React (`abort()`) y atajos de tipado en mocks (`as unknown as`). Documentar esos fallos directamente en `AGENTS.md` y validarlos con tests automatizados permitió convertir errores recurrentes en controles automáticos para las tareas siguientes.