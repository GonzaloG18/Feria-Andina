# Changelog

Todos los cambios notables de **Feria Andina** se documentan en este archivo.

El formato está basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/),
y este proyecto adhiere a [Semantic Versioning](https://semver.org/lang/es/).

## [0.2.0] - 2026-12-10

### Added
- Capa de persistencia relacional **MySQL 8.0+** con `mysql2/promise`, esquema físico `api/sql/schema.mysql.sql`, inicialización automática `asegurarEsquemaYDatosIniciales` y respaldo SQL local persistente en `api/data/`.
- Carrito de compras en Redux Toolkit (`carritoSlice.ts` y `CarritoCompras.tsx`) con controles `+` y `−` acotados al stock disponible, cálculo exacto en centavos de pesos argentinos (`$`), botón `Vaciar carrito` y confirmación segura con JWT.
- Vistas completas con identidad visual **Andino Terracota y Pizarra**: `PantallaAcceso.tsx`, `VistaMisPedidos.tsx` y `PanelCooperativa.tsx` (ABM de productos `+1`/`-1`/`Sin stock`/`Eliminar`, pedidos recibidos y panel de métricas de ventas).
- Nuevos endpoints protegidos y de consulta: `GET /productos/buscar` (buscador transversal por texto, cooperativa y stock), `PATCH /productos/:id`, `DELETE /productos/:id`, `GET /pedidos/resumen-ventas` y `GET /autenticacion/perfil`.
- Plantillas `api/.env.example` y `web/.env.example`, scripts automatizados `npm run check`, `npm run db:reset`, `npm run test:coverage` y comando de IA `/describir-pr` en `.agents/`.
- Bitácoras de calidad y automatización `docs/bitacora-m4.md`, `docs/bitacora-m5.md` y guía `docs/carrito-seguridad-mysql.md`.

### Changed
- Migración de consultas SQL en `/api/src/services/` a marcadores posicionales `?` compatibles con MySQL sin uso de `SELECT *` y carga de ítems de pedidos en lote para eliminar consultas N+1.
- Refactors internos sin cambio de comportamiento: centralización de aritmética monetaria en `api/src/utils/moneda.ts` y extracción de `prepararSolicitudPedidoValidada` en `pedidoService.ts`.
- Endurecimiento de `.github/workflows/ci.yml` con permisos mínimos (`contents: read`) y ejecución sobre ramas `feat/**` y Pull Requests hacia `main`.

### Fixed
- Alineación exacta de `docs/openapi.yaml` con los validadores y controladores reales de `/productos`, `/pedidos` y `/autenticacion`.

### Security
- Corrección de vulnerabilidad **OWASP A01:2025 (Broken Access Control)** en `POST /autenticacion/registro`: bloqueo con `403 Forbidden` ante intentos anónimos de auto-asignarse roles `cooperativa` o `administrador` o vincular un `cooperativaId` ajeno (`seguridadOwasp.spec.ts`).
- Limitador de tasa en memoria (`limitadorTasa.ts`) sobre `/autenticacion/*` y `POST /pedidos` (`429 Too Many Requests`), y recálculo obligatorio de precios en servidor bajo bloqueo `SELECT ... FOR UPDATE`.

## [0.1.0] - 2026-12-04

### Added
- Diseño iterativo e implementación inicial de la API REST de pedidos (`POST /pedidos`, `GET /pedidos`, `GET /pedidos/:id`, `PATCH /pedidos/:id/estado`) y catálogo paginado (`GET /productos?cooperativaId=<uuid>&pagina=<n>`).
- Autenticación con `bcrypt` (factor de costo 12) y tokens JWT firmados con HMAC-SHA256 (`timingSafeEqual`).
- Frontend inicial en React 18 + TypeScript estricto + Redux Toolkit (`catalogoSlice.ts`, `Catalogo.tsx`, `TarjetaProducto.tsx`) con separación RSC / `'use client'`.
- Biblioteca inicial de skills de IA en `.agents/skills/` (`nuevo-endpoint`, `debug-error`, `refactor-seguro`), `AGENTS.md` y bitácoras `docs/bitacora-m2.md` y `docs/bitacora-m3.md`.
