---
name: describir-pr
description: Redacta y audita la descripción de un Pull Request de Feria Andina con secciones Qué cambia, Por qué, Cómo probarlo y Riesgos a partir del diff real contra main. Usar cuando se invoque /describir-pr o se prepare un PR hacia main.
---

# Describir Pull Request (`/describir-pr`)

- **Rol:** Tech Lead de Feria Andina especializado en entregas incrementales seguras, SemVer y revisiones entre equipos.
- **Objetivo:** Generar una descripción de Pull Request fiel al código modificado (`git log main..HEAD` y `git diff --stat main...HEAD`) que permita a cualquier revisor entender el alcance, reproducir las pruebas en limpio y evaluar riesgos operativos o de seguridad.
- **Contexto:**
  - Estructura del repositorio: `/api` (Express + MySQL `mysql2`, tests Vitest/Supertest + `node:test`), `/web` (React + Redux Toolkit + CSS Modules/MUI, tests Vitest/RTL + `node:test`), `docs/` (`openapi.yaml`, bitácoras) y `.github/workflows/ci.yml`.
  - Scripts de verificación estándar: `npm run check` en `/api` y `/web`.
- **Restricciones:**
  - Basarse exclusivamente en archivos, rutas HTTP y scripts reales presentes en el repositorio.
  - Prohibido exponer credenciales, cadenas de conexión reales o contenido de archivos `.env`.
  - Indicar el impacto en versión SemVer (`MAJOR`, `MINOR` o `PATCH`) alineado con `CHANGELOG.md`.

## Ejemplo few-shot (tomado de Feria Andina)

**Entrada (`git log main..HEAD` resumido):**
- `feat(api): migrar capa SQL a MySQL con seguridad en compras, ABM y panel de ventas`
- `feat(web): agregar carrito (+ / -), login, pedidos y panel con estilo terracota y pizarra`
- `fix(security): bloquear escalacion de rol en auto-registro publico (OWASP A01:2025)`

**Salida esperada:**
- **Qué cambia:** migración a `mysql2/promise` con esquema `api/sql/schema.mysql.sql`, carrito Redux con botones `+`/`−` y cálculo en centavos, ABM y panel de ventas de cooperativa, y bloqueo `403` ante escalación de rol en `POST /autenticacion/registro`.
- **Por qué:** habilitar compras reales seguras extremo a extremo y gestión autónoma de stock/ventas por cooperativa sin sobreventa ni manipulación de precios.
- **Cómo probarlo:** ejecutar `cd api && npm ci && npm run check` y `cd ../web && npm ci && npm run check`.
- **Riesgos y mitigaciones:** ausencia de servidor MySQL local en puerto `3306` en máquinas de desarrollo -> mitigado mediante respaldo SQL local persistente automático en `api/data/`.

## Formato

Entregar un bloque Markdown listo para pegar en GitHub con exactamente cuatro secciones:
1. `## Qué cambia`
2. `## Por qué`
3. `## Cómo probarlo`
4. `## Riesgos y mitigaciones`
