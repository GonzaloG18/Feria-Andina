# Feria Andina

Plataforma web para la gestión de catálogo de productos y pedidos directos a cooperativas regionales andinas. El repositorio está organizado en dos paquetes independientes (`/web` y `/api`) con tipado estricto en TypeScript y pruebas automatizadas.

## 1. Stack tecnológico

- **Frontend (`/web` — `feria-andina-web`):**
  - React `^18.3.1` y TypeScript `^5.6.3` (separación entre componentes servidor y cliente `'use client'`).
  - Estado global con Redux Toolkit `^2.3.0` y React Redux `^9.1.2`.
  - Interfaz con Material UI (`@mui/material ^6.1.6`, Emotion `^11.13.x`) y CSS Modules.
  - Entorno de desarrollo y testing con Vite, Vitest `^5.1.2`, React Testing Library `^16.3.3` (`jsdom ^29.1.1`) y ESLint `^9.14.0` (`typescript-eslint ^8.15.0`).
- **Backend (`/api` — `feria-andina-api`):**
  - Node.js con Express `^4.21.1` (ESM `"type": "module"`) y TypeScript `^5.6.3`.
  - Acceso a datos y transacciones sobre PostgreSQL con `pg ^8.13.1`.
  - Seguridad con `bcrypt ^6.0.0`, `helmet ^8.0.0` y `cors ^2.8.5`.
  - Testing y calidad con Vitest `^5.1.2`, Supertest `^7.3.2`, PGlite (`@electric-sql/pglite ^0.6.1`, `@electric-sql/pglite-socket ^0.3.1`) y ESLint `^9.14.0`.

---

## 2. Requisitos previos

- **Node.js:** `>= 22.0.0` (declarado en el campo `engines` de `api/package.json` y `web/package.json`) junto con `npm`.
- **Base de datos:** **PostgreSQL** para levantar el servidor `/api` conectado a una base persistente.
  *(Nota: para ejecutar `npm test` en `/api` no es necesario tener PostgreSQL instalado localmente, ya que la suite de integración levanta una instancia PostgreSQL efímera con PGlite cuando `DATABASE_URL` no está definida).*

---

## 3. Instalación y puesta en marcha paso a paso

### 3.1 Clonar el repositorio

```bash
git clone https://github.com/GonzaloG18/Feria-Andina.git
cd Feria-Andina
```

### 3.2 Instalar dependencias en cada paquete

El repositorio no tiene un `package.json` en la raíz; las dependencias se instalan por separado en `/api` y `/web`:

```bash
cd api
npm ci

cd ../web
npm ci
```

*(Si no utilizas instalación limpia por lockfile, también puedes usar `npm install` en cada carpeta).*

### 3.3 Configurar variables de entorno

Los archivos `.env` y `.env.*` están excluidos en `.gitignore` y el repositorio no incluye un `.env.example`. Exporta en tu entorno las variables que lee cada módulo:

**Variables leídas en `/api`:**
- `DATABASE_URL`: cadena de conexión a PostgreSQL (`api/src/config/db.ts`).
- `PORT`: puerto HTTP del servidor Express (`api/src/server.ts`, valor por defecto `4000`).
- `CORS_ORIGIN`: origen permitido para peticiones CORS (`api/src/app.ts`; si no se define, CORS permanece deshabilitado).
- `NODE_ENV`: entorno de ejecución (`api/src/middlewares/errores.ts`; en `production` oculta detalles de errores internos).

**Variables opcionales leídas en `/web`:**
- `VITE_API_URL`: URL base de la API para el cliente en producción (`web/src/client/main.tsx`, por defecto `/api`).
- `VITE_COOPERATIVA_ID`: UUID de cooperativa inicial por defecto en producción (`web/src/client/main.tsx`).
- `WEB_PORT` y `API_URL`: usadas únicamente por el servidor opcional de vista previa SSR (`web/src/server/servidorVistaPrevia.tsx`, valores por defecto `3000` y `http://127.0.0.1:4000`).

### 3.4 Inicialización de la base de datos

Actualmente no hay un script de migración en `api/package.json`. Antes de iniciar `/api` contra tu instancia de PostgreSQL, crea las tablas del dominio (`cooperativas`, `usuarios`, `productos`, `pedidos`, `items_pedido`) siguiendo la definición documentada en [docs/api-pedidos.md](./docs/api-pedidos.md).

---

## 4. Comandos disponibles

### Backend (`/api`)

Ejecutar desde la carpeta `api/`:

| Comando | Script en `api/package.json` | Descripción |
| :--- | :--- | :--- |
| `npm run build` | `tsc` | Compila el código TypeScript hacia `api/dist/`. |
| `npm start` | `node dist/server.js` | Inicia el servidor HTTP compilado (ejecutar `npm run build` antes). |
| `npm run typecheck` | `tsc --noEmit` | Verifica tipos estrictos sin emitir archivos. |
| `npm run lint` | `eslint src` | Ejecuta el linter ESLint sobre `api/src/`. |
| `npm test` | `vitest run && npm run build && node --test "dist/__tests__/*.test.js"` | Corre todas las suites unitarias, de integración (Supertest + PostgreSQL) y de seguridad. |

### Frontend (`/web`)

Ejecutar desde la carpeta `web/`:

| Comando | Script en `web/package.json` | Descripción |
| :--- | :--- | :--- |
| `npm run dev` | `vite` | Inicia el servidor de desarrollo interactivo con Vite en `http://127.0.0.1:5173`. |
| `npm run build` | `vite build` | Genera el bundle estático de producción en `web/dist/`. |
| `npm run preview:ssr` | `tsc -p tsconfig.test.json && node dist/server/servidorVistaPrevia.js` | Compila y levanta el servidor local de vista previa SSR. |
| `npm run typecheck` | `tsc --noEmit && tsc -p tsconfig.vitest.json --noEmit` | Verifica el tipado estricto de la aplicación y de los tests. |
| `npm run lint` | `eslint src` | Revisa el estilo y las reglas de TypeScript en `web/src/`. |
| `npm test` | `vitest run && tsc -p tsconfig.test.json && node --test "dist/__tests__/*.test.js"` | Ejecuta los tests de componentes con React Testing Library y los tests de store/servicios. |

---

## 5. Estructura del proyecto

```text
Feria-Andina/
├── .agents/
│   └── skills/                # Skills reutilizables para agentes de IA (nuevo-endpoint, debug-error, refactor-seguro)
├── api/                       # Backend REST en Node.js + Express + PostgreSQL
│   ├── src/
│   │   ├── config/            # Pool de conexiones y helper transaccional (db.ts)
│   │   ├── routes/            # Definición declarativa de rutas (/autenticacion, /cooperativas, /productos, /pedidos)
│   │   ├── validators/        # Validación estructural de params, query y body
│   │   ├── middlewares/       # Autenticación, autorización por rol/cooperativa y manejo centralizado de errores
│   │   ├── controllers/       # Adaptadores HTTP (extracción de request y respuesta JSON)
│   │   ├── services/          # Reglas de negocio, máquina de estados, control anti-IDOR y consultas SQL
│   │   ├── types/             # Interfaces y tipos estrictos del dominio en español
│   │   ├── utils/             # Hashing de contraseñas con bcrypt y utilidades compartidas
│   │   ├── __tests__/         # Suites unitarias y de integración con Vitest, Supertest y node:test
│   │   ├── app.ts             # Configuración de Express, helmet y CORS
│   │   └── server.ts          # Punto de entrada HTTP y cierre ordenado (SIGTERM/SIGINT)
│   ├── eslint.config.mjs
│   ├── package.json
│   ├── tsconfig.json
│   └── vitest.config.mjs
├── web/                       # Frontend en React + TypeScript + Redux Toolkit + MUI / CSS Modules
│   ├── src/
│   │   ├── server/            # Componentes servidor (RSC) y servidor local de vista previa SSR
│   │   ├── client/            # Componentes cliente ('use client': Catalogo, TarjetaProducto, ProveedoresCliente)
│   │   ├── services/          # Cliente fetch tipado y servicios HTTP de productos y pedidos
│   │   ├── store/             # Configuración de Redux Toolkit, hooks tipados y slices (catalogo, producto)
│   │   ├── types/             # Tipos del dominio, CSS Modules y entorno Vite
│   │   └── __tests__/         # Pruebas con React Testing Library (Vitest/jsdom) y node:test
│   ├── index.html
│   ├── eslint.config.mjs
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.mjs
│   └── vitest.config.mjs
├── docs/                      # Especificaciones técnicas (api-pedidos.md, api-productos.md, web-catalogo.md) y bitácoras (M2, M3)
├── AGENTS.md                  # Reglas de arquitectura, seguridad y checklist de calidad para agentes de IA
├── .gitignore                 # Exclusión de node_modules/, dist/ y archivos .env
└── README.md                  # Guía principal del repositorio
```
