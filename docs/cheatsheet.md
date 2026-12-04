# Cheatsheet · Feria Andina (Desarrollo asistido con IA)

## 1. Comandos rápidos (Node 22+)
| Acción | Backend (`/api`) | Frontend (`/web`) |
| :--- | :--- | :--- |
| **Instalar** | `npm ci` *(pedir permiso antes)* | `npm ci` *(pedir permiso antes)* |
| **Desarrollo** | `npm run build && npm start` | `npm run dev` (`:5173`) |
| **Tipado estricto** | `npm run typecheck` | `npm run typecheck` |
| **Linter** | `npm run lint` | `npm run lint` |
| **Tests** | `npm test` *(Vitest + PGlite + node:test)* | `npm test` *(Vitest + RTL + node:test)* |

**Flujo Git obligatorio:** 1 rama por tarea → commits chicos (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `ci:`) → pasar `typecheck + lint + test` antes de subir.

---

## 2. Reglas innegociables (`AGENTS.md`)
- **TypeScript estricto:** Prohibido `any`, `as any`, `@ts-ignore` y dobles casteos (`as unknown as ...`). Usar `unknown` + narrowing o `vi.spyOn` en tests.
- **Dominio en español:** Rutas, tipos, tablas, slices y funciones (`producto`, `pedido`, `cooperativa`, `usuario`).
- **SQL y Seguridad (`/api`):** Prohibido `SELECT *` o concatenar SQL. Usar parámetros `$1, $2...`, proyectar columnas exactas, validar `pagina >= 1`, `bcrypt` (10–12 rounds), `helmet`, CORS restrictivo y transacciones `FOR UPDATE` para stock.
- **React y RSC (`/web`):** Separación estricta entre `src/server/` (RSC) y `src/client/` (`'use client'`). Redux/MUI solo en cliente. Listas con `key={producto.id}`. Cancelar thunks con `abort()` en `useEffect`.
- **Testing accesible:** En React Testing Library usar `getByRole` / `getByText` (nunca `getByTestId`).
- **Límites del agente:** Nunca ejecutar `npm install`, `git commit`, `git push` ni leer/editar `.env` sin autorización explícita. Actualizar `README.md` en cada cambio.

---

## 3. Biblioteca de Skills (`.agents/skills/`)
- **`nuevo-endpoint`:** Crea rutas REST en `/api` respetando `routes -> validators -> controllers -> services -> db.ts`, middlewares de rol/cooperativa, tests y `api/README.md`.
- **`debug-error`:** Analiza un *stack trace* en `/api` o `/web`, ubica la causa raíz, escribe primero un test que reproduzca el fallo y aplica el fix mínimo.
- **`refactor-seguro`:** Mejora estructura (DRY, guardas, separación de capas) exigiendo que **todos los tests existentes pasen sin modificarse**.

---

## 4. Prompts efectivos usados en el proyecto
- **Diseño iterativo (4 pasos):** *"Actuá como arquitecto backend. Paso 1 de 4: definí únicamente el Modelo de datos (atributos, tipos, PK/FK, cardinalidad). No escribas código todavía; esperá mi aprobación."*
- **Feature completa con verificación:** *"Implementá `[endpoint/componente]` siguiendo `AGENTS.md` y el contrato en `docs/`. Incluí tests unitarios/integración cubriendo casos borde (`stock === 0`, `pagina < 1`) y actualizá el README."*
- **Auditoría de regresión:** *"Rompé temporalmente la condición de `[regla crítica]` y corré `npm test` para comprobar que la suite detecta el fallo."*

---

## 5. Errores típicos de la IA en Feria Andina (y cómo frenarlos)
| Error cometido por la IA | Cómo lo detectamos | Regla / Fix aplicado |
| :--- | :--- | :--- |
| **Columna SQL inexistente:** Escribió `SELECT ... precio` en lugar de `precio_unitario`. | Contraste contra el esquema físico de `docs/api-pedidos.md`. | Usar alias explícito: `precio_unitario AS precio` + test que verifica SQL sin `SELECT *`. |
| **Fuga en `useEffect`:** Despachó thunk Redux sin cancelar al desmontar o cambiar de página. | Revisión de condiciones de carrera en `Catalogo.tsx`. | Guardar promesa y devolver `() => peticion.abort()`; ignorar `action.meta.aborted` en slice. |
| **Doble casteo en tests:** Mockeó `fetch` con `as unknown as typeof fetch`. | Auditoría de tipado estricto en `TarjetaProducto.test.tsx`. | Reemplazar por `vi.spyOn(globalThis, 'fetch').mockResolvedValue(...)` + `vi.restoreAllMocks()`. |
| **Confianza en datos del cliente:** Sugerir recibir `compradorId` o `precioUnitario` en `POST /pedidos`. | Revisión de seguridad del contrato REST. | Tomar `compradorId` del token (`req.usuario`) y `precioUnitario` siempre desde PostgreSQL. |