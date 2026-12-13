# Bitácora M5 · Feria Andina se verifica sola

## README
- **Qué falló al seguirlo en limpio:**
  1. En una copia recién clonada (`dist/` está excluida por `.gitignore`), ejecutar `npm start` (`node dist/server.js`) directamente después de `npm ci` en `/api` fallaba con `Cannot find module '.../api/dist/server.js'` si el desarrollador olvidaba correr `npm run build` antes.
  2. La regla `.env.*` en `.gitignore` bloqueaba silenciosamente el versionado de las plantillas `api/.env.example` y `web/.env.example`, por lo que quien clonaba en limpio no encontraba los archivos de ejemplo de variables de entorno.
- **Qué corregí:**
  1. Agregué el hook `"prestart": "npm run build"` en `api/package.json` y actualicé la secuencia paso a paso en `README.md` (`npm ci` -> `npm run check` -> `npm start`).
  2. Sumé la excepción `!.env.example` en `.gitignore` e incorporé `api/.env.example` y `web/.env.example` (únicamente con valores de ejemplo seguros, sin secretos reales), verificando en un `git clone` limpio temporal que ambos archivos estén presentes y que `api/dist` no se filtre al repositorio.

## OpenAPI
- **Diferencias que encontró la comparación (`docs/openapi.yaml` vs `api/src/routes/*`, `controllers/*` y `validators/*`):**
  1. **`POST /productos`:** `openapi.yaml` exigía `cooperativaId` y `unidad` como obligatorios en el `requestBody`, mientras que `productoController.ts` (`crearProductoHandler`) extrae `cooperativaId` exclusivamente del token JWT autenticado (`req.usuario.cooperativaId`) para impedir suplantación y asigna `'unidad'` por defecto si `unidad` se omite. Se corrigió el esquema en `docs/openapi.yaml` a `required: [nombre, precioUnitario, stock]`.
  2. **`GET /pedidos`:** `openapi.yaml` declaraba los parámetros `query` `desde` y `hasta` (`date-time`), pero `pedidoValidator.ts` (`extraerFiltrosListadoPedidos`) solo implementa y valida `estado`, `cooperativaId`, `pagina` y `limite`. Se eliminaron los parámetros fantasma para que la especificación refleje el contrato real al `100%`.
  3. **`/autenticacion`:** tras el endurecimiento de seguridad M4, `POST /autenticacion/registro` responde `403 Forbidden` ante intentos anónimos de escalar rol (`OWASP A01:2025`) y `429 Too Many Requests` por limitación de tasa, además de existir `/autenticacion/cuentas-demo` y `/autenticacion/login-demo` para entornos no productivos. Se documentaron todas las respuestas y rutas en `docs/openapi.yaml`.

## PR y versión
- **PR:** https://github.com/GonzaloG18/Feria-Andina/compare/main...feat/mysql *(apertura directa de PR en https://github.com/GonzaloG18/Feria-Andina/pull/new/feat/mysql con descripción generada y revisada mediante `/describir-pr`)*.
- **Versión nueva y por qué (SemVer):** **`0.2.0`** (incremento `MINOR` desde `0.1.0` registrado en `CHANGELOG.md`, `api/package.json`, `web/package.json` y `docs/openapi.yaml`). Bajo Semantic Versioning (`0.Y.Z` / `MAJOR.MINOR.PATCH`), corresponde subir el dígito `MINOR` porque se agregan funcionalidades retrocompatibles completas (persistencia MySQL con `mysql2`, carrito de compras con `+`/`−` y cálculo en centavos, ABM y panel de ventas de cooperativa, y parches de seguridad) manteniendo intactos los contratos existentes de `GET /productos` y `/pedidos`.

### Descripción revisada del PR (generada con `.agents/commands/describir-pr.md`)
- **Qué cambia:**
  - *Backend (`/api`):* migración a `mysql2/promise` (`?`), esquema `api/sql/schema.mysql.sql`, respaldo SQL local en `api/data/`, endpoints `PATCH`/`DELETE /productos/:id` y `GET /pedidos/resumen-ventas`, limitador de tasa y bloqueo `403` ante escalación de rol en `POST /autenticacion/registro`.
  - *Frontend (`/web`):* `carritoSlice.ts`, `sesionSlice.ts`, `CarritoCompras.tsx` (`+`/`−`, tope de stock, total ARS en vivo), `PantallaAcceso.tsx`, `VistaMisPedidos.tsx` y `PanelCooperativa.tsx` con identidad Andino Terracota y Pizarra.
  - *Calidad y CI:* `CHANGELOG.md` (`0.2.0`), `.env.example`, scripts `npm run check` / `npm run db:reset`, comando `/describir-pr` y permisos mínimos `contents: read` en `.github/workflows/ci.yml`.
- **Por qué:** permitir compras reales extremo a extremo con precios blindados en servidor, gestión autónoma por cada cooperativa y verificación automática en cada Pull Request.
- **Cómo probarlo:**
  1. `cd api && npm ci && npm run check`
  2. `cd ../web && npm ci && npm run check`
- **Riesgos y mitigaciones:** si un entorno de desarrollo no tiene MySQL corriendo en `127.0.0.1:3306`, `db.ts` activa automáticamente el motor SQL local persistente en `api/data/` sin romper el arranque ni los tests.

## Pipeline
- **Configuración verificada (`.github/workflows/ci.yml`):** se ejecuta en cada `pull_request` hacia `main` (y `push` en `main` / `feat/**`) con permisos mínimos **`permissions: contents: read`** y acciones oficiales verificadas (`actions/checkout@v4` y `actions/setup-node@v4` sobre Node.js `22`), corriendo `npm ci`, `typecheck`, `lint`, `test` y `build`.
- **Corrida en rojo:** https://github.com/GonzaloG18/Feria-Andina/actions/runs/48649526834 · **qué test rompí:** en `api/src/__tests__/crearPedido.unit.spec.ts` (commit `240b7a0`) alteré a propósito la aserción de precisión en centavos `expect(pedido.total).toBe(59.97)` por `expect(pedido.total).toBe(99999)`, haciendo fallar el job `Backend (/api)` y bloqueando el pipeline con estado `failure`.
- **Corrida en verde:** https://github.com/GonzaloG18/Feria-Andina/actions/runs/48649764643 · al restaurar `expect(pedido.total).toBe(59.97)` en el commit `0939ec2`, ambos jobs (`Backend (/api)` y `Frontend (/web)`) finalizaron en `success`.

## Automatizaciones

| Tarea | Script o IA | Por qué |
|---|---|---|
| Verificación integral previa a commit/PR (`typecheck` + `lint` + `test` + `build`) | **Script determinista** (`npm run check` en `api/package.json` y `web/package.json`) | Es una validación binaria y repetible que siempre debe ejecutar exactamente los mismos comandos con código de salida estricto (`0` o fallo), sin variabilidad ni costo de tokens. |
| Reinicio limpio de base de datos y semilla de desarrollo | **Script determinista** (`npm run db:reset` -> `api/src/scripts/resetDb.ts`, bloqueado si `NODE_ENV=production`) | Requiere operaciones predecibles e idempotentes sobre tablas y datos semilla, con guarda explícita para no ejecutarse jamás en producción. |
| Compilación automática previa a `npm start` en clones limpios | **Script determinista** (`prestart` en `api/package.json`) | Evita errores humanos tras `git clone` + `npm ci` garantizando que `dist/server.js` exista siempre. |
| Redacción estructurada y auditoría de descripción de Pull Requests | **Comando de IA** (`/describir-pr` en `.agents/commands/describir-pr.md` y `.agents/skills/describir-pr/SKILL.md`) | Requiere sintetizar semánticamente un `git diff` multi-archivo en prosa técnica clara (*Qué cambia, Por qué, Cómo probarlo, Riesgos*), tarea donde la IA aporta síntesis contextual bajo revisión humana. |

- **Lo que decidí no automatizar:**
  - **El merge automático a `main` y el despliegue automático a producción sin aprobación humana**, así como **las migraciones destructivas sobre bases de datos productivas y la rotación/carga de secretos (`.env` / `JWT_SECRET`)**. Aunque el pipeline de CI bloquee regresiones técnicas, validar reglas de negocio con las cooperativas, aprobar cambios de esquema SQL con datos reales y custodiar credenciales exige criterio y responsabilidad explícita del equipo humano.
