# Feria Andina · Instrucciones para agentes de IA

## Stack
- **Front (`/web`):** React + TypeScript + Redux Toolkit + MUI + CSS Modules (identidad visual Andino Terracota y Pizarra).
- **Back (`/api`):** Node.js + Express + MySQL (`mysql2/promise`, con respaldo SQL local persistente automático en `api/data/` si el puerto `3306` no está activo en desarrollo).

## Comandos
- Instalar dependencias (solo con autorización explícita del usuario): `npm install`
- Correr tests: `npm test`
- Revisar estilo: `npm run lint`

## Convenciones de código y arquitectura
- **TypeScript estricto:** Prohibido usar `any` y dobles casteos forzados (`as unknown as ...`) en componentes, slices o tests. Mantener `strict: true` en todos los `tsconfig.json` (usar `unknown` y narrowing/validación o `vi.spyOn` en pruebas).
- **Testing accesible en `/web`:** En React Testing Library priorizar consultas por rol y texto (`getByRole`, `getByText`) evitando `getByTestId`, asegurar `key` estable (`producto.id`) en listas y cancelar peticiones asíncronas (`abort()`) al limpiar `useEffect`.
- **Lenguaje de dominio en español:** Usar nombres del dominio en español en tipos, modelos, rutas, slices, tablas y funciones (`producto`, `pedido`, `cooperativa`, `usuario`, etc.).
- **Separación en RSC (`/web`):**
  - Mantener una separación estricta entre **React Server Components** (`/web/src/server`) y **Client Components** (`/web/src/client`, marcados con `'use client'`).
  - Los *providers* de Redux Toolkit y MUI, hooks de estado/efectos y componentes interactivos de MUI deben residir exclusivamente en componentes cliente (`'use client'`), manteniendo la composición y obtención de datos en componentes servidor cuando corresponda.
- **Control de versiones compatibles:** Verificar compatibilidad entre versiones de Node.js, TypeScript, React, Redux Toolkit, MUI y dependencias de `/api` antes de proponer cambios o actualizaciones.
- **Documentación sincronizada:** Crear o actualizar la documentación (`README.md` raíz, `web/README.md` y `api/README.md`) cada vez que se cambie el código (endpoints, servicios, límites RSC/cliente, flujos de autenticación o configuración).
- **Conventional Commits:** Usar prefijos estándar (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`).

## Flujo de trabajo con Git y pruebas locales
- **Repositorio remoto:** `https://github.com/GonzaloG18/Feria-Andina`
- **Git como red de seguridad:** Trabajar con **una rama por tarea** y **commits chicos** y atómicos para poder volver atrás rápidamente ante cualquier fallo.
- **`.gitignore` desde el primer commit:** Mantener excluidos `.env` (y `.env.*`), `node_modules/` y artefactos compilados (`dist/`).
- **Probar localmente antes de avanzar:** Verificar siempre de forma local el funcionamiento, tipado, linter y pruebas de lo construido antes de pasar a la siguiente tarea o subir cambios.
- **Confirmación obligatoria:** **Siempre preguntar al usuario antes de descargar paquetes (`npm install` u otras descargas) o antes de realizar un `git commit` (y `git push`).**

## Seguridad en Node.js y Express (`/api`)
- **Autenticación y contraseñas (`bcrypt`):**
  - Usar `bcrypt` en modo asíncrono (`bcrypt.hash`, `bcrypt.compare`) con factor de costo (*salt rounds*) adecuado (mínimo 10–12).
  - Nunca almacenar, registrar en logs ni devolver contraseñas en texto plano o hashes de contraseña en las respuestas de la API.
- **Middlewares y procesos de autenticación:**
  - Validar y sanitizar entradas en middlewares/esquemas antes de ejecutar lógica de negocio.
  - Verificar tokens/sesiones con firma criptográfica (`HMAC-SHA256` + `timingSafeEqual` + `exp`) y aplicar autorización explícita por rol y pertenencia a `cooperativa` en cada ruta protegida.
  - **Prevención de escalación de privilegios (OWASP A01:2025 Broken Access Control):** en endpoints públicos de auto-registro (`POST /autenticacion/registro`), permitir únicamente el alta de cuentas con rol `comprador` (`cooperativaId: null`) y rechazar con `403 Forbidden` cualquier intento anónimo de asignarse `cooperativa` o `administrador`.
  - Centralizar el manejo de errores para no exponer *stack traces*, consultas SQL ni detalles internos en producción.
- **Base de datos y superficie de ataque:**
  - Usar siempre consultas parametrizadas con `?` sobre `mysql2/promise` (prohibida la concatenación de strings en SQL para prevenir SQL injection).
  - Prohibido usar `SELECT *`; proyectar explícitamente las columnas requeridas por el contrato verificando su correspondencia con el esquema físico de MySQL (`api/sql/schema.mysql.sql`).
  - Toda consulta paginada debe validar estrictamente límites inferiores (`pagina >= 1` entero positivo) antes de calcular `OFFSET`.
  - Aplicar cabeceras de seguridad (`helmet`), configuración restrictiva de CORS y límites de peticiones (`crearLimitadorTasa`) en endpoints sensibles (login, registro y confirmación de compras `POST /pedidos`).
  - En compras (`POST /pedidos`), recalcular siempre precios unitarios y totales en centavos enteros en servidor desde la base de datos bajo bloqueo `SELECT ... FOR UPDATE`, ignorando cualquier precio o `compradorId` enviado desde el cliente.

## Verificaciones obligatorias sobre código generado (Checklist M3)
- **Sin `any` ni casteos forzados:** Prohibido `any`, `as any` y dobles casteos (`as unknown as ...`) tanto en producción como en slices y tests (preferir `vi.spyOn` para mocks tipados).
- **Sin `SELECT *` ni interpolación en SQL:** Usar exclusivamente consultas parametrizadas (`?`) y listar solo las columnas requeridas por el contrato del endpoint, verificando que coincidan con el esquema físico de MySQL (usando `AS` cuando difieran, ej. `precio_unitario AS precio`).
- **Paginación segura:** Validar siempre límites inferiores (`pagina >= 1` entero positivo) antes de calcular `OFFSET`, respondiendo `400 Bad Request` ante valores inválidos o no numéricos.
- **Listas y efectos en React (`/web`):** Renderizar colecciones con `key` estable de dominio (`key={producto.id}`, nunca índice de array), consumir Redux únicamente mediante `useAppSelector` / `useAppDispatch` y abortar thunks en vuelo (`abort()`) al desmontar o cambiar parámetros en `useEffect`.
- **Tests accesibles y verificables:** En React Testing Library consultar el DOM por rol o texto (`getByRole`, `getByText`) en lugar de `getByTestId` / `data-testid`, y cubrir casos borde explícitos (ej. `stock === 0` mostrando `Sin stock`).

## Prohibiciones (No hacer)
- **No descargar dependencias ni hacer `git commit` sin preguntar antes** y obtener confirmación explícita del usuario.
- **No agregar dependencias nuevas sin avisar.**
- **No leer ni modificar archivos `.env`** (ni crear `.env` con secretos reales).
- **No cambiar la estructura base de carpetas** (`/web` y `/api`) sin autorización.
