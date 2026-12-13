# Feria Andina

Plataforma web de comercio justo regional para la gestión de catálogo cooperativo, carrito de compras con cálculo en vivo en pesos argentinos (`$`), compra transaccional segura y panel integral de administración y ventas para cooperativas andinas. El repositorio se organiza en dos paquetes independientes (`/web` y `/api`) con TypeScript estricto y pruebas automatizadas.

## 1. Stack tecnológico

- **Frontend (`/web` — `feria-andina-web`):**
  - React `^18.3.1` y TypeScript `^5.6.3` (separación estricta entre componentes servidor RSC y cliente `'use client'`).
  - Estado global con Redux Toolkit `^2.3.0` (`catalogoSlice`, `carritoSlice`, `sesionSlice`, `productoSlice`) y React Redux `^9.1.2`.
  - Interfaz con identidad visual **Andino Terracota y Pizarra** sobre Material UI (`@mui/material ^6.1.6`) y CSS Modules encapsulados.
  - Entorno de desarrollo y testing con Vite, Vitest `^5.1.2`, React Testing Library `^16.3.3` (`jsdom ^29.1.1`) y ESLint `^9.14.0` (`typescript-eslint ^8.15.0`).
- **Backend (`/api` — `feria-andina-api`):**
  - Node.js (`>= 22.0.0`) con Express `^4.21.1` (ESM `"type": "module"`) y TypeScript `^5.6.3`.
  - Base de datos relacional **MySQL** con `mysql2 ^3.11.5` (`mysql2/promise`, consultas parametrizadas `?`, transacciones ACID y bloqueo `SELECT ... FOR UPDATE`), más respaldo SQL persistente local automático en `api/data/` cuando no hay un servidor MySQL corriendo en `127.0.0.1:3306`.
  - Seguridad con `bcrypt ^6.0.0` (factor 12), tokens JWT firmados con HMAC-SHA256 (`node:crypto`), limitador de tasa por IP/usuario (`limitadorTasa.ts`), `helmet ^8.0.0` y `cors ^2.8.5`.
  - Testing y calidad con Vitest `^5.1.2`, Supertest `^7.3.2`, `node:test` y ESLint `^9.14.0`.

---

## 2. Funcionalidades principales

1. **Acceso y autenticación segura:**
   - Ingreso rápido con perfiles regionales de prueba (5 cooperativas del NOA y 3 compradores) autenticado en servidor contra hashes `bcrypt` reales, además de inicio de sesión manual y registro de nuevas cuentas.
2. **Catálogo y Carrito de Compras (`+` / `−` y precios en vivo):**
   - Selector de cooperativas regionales, tarjetas con stock disponible o estado `Sin stock` (`No disponible`).
   - Carrito lateral interactivo con botones `+` y `−` limitados al stock real de cada producto, cálculo instantáneo en centavos enteros de subtotales y total en ARS (`$`), botón `Vaciar carrito` y confirmación segura de pedido.
3. **Seguridad en las compras (`POST /pedidos`):**
   - Verificación obligatoria de JWT Bearer (`HS256` con `timingSafeEqual` y expiración), extracción de `compradorId` exclusivamente del token verificado (anti-suplantación), recálculo de precios desde MySQL ignorando cualquier monto enviado por el cliente, limitación de peticiones (rate limiting) y descuento atómico de stock con `SELECT ... FOR UPDATE`.
4. **Historial `Mis pedidos` y `Panel de Cooperativa`:**
   - Vista de comprador con seguimiento de estados y cancelación de pedidos pendientes con restitución automática de stock.
   - Panel exclusivo de cooperativa con **Productos (ABM)** (`Publicar`, `-1 stock`, `+1 stock`, `Sin stock`, `Eliminar`), **Pedidos recibidos** (flujo de estados) y **Panel de ventas** (total acumulado, ventas por producto y evolución mensual).

---

## 3. Instalación y puesta en marcha

```bash
git clone https://github.com/GonzaloG18/Feria-Andina.git
cd Feria-Andina

# 1. Instalar, verificar y levantar el Backend (/api en http://127.0.0.1:4000)
cd api
npm ci
npm run check
npm start

# 2. En otra terminal, instalar, verificar y levantar el Frontend (/web en http://localhost:5173)
cd web
npm ci
npm run check
npm run dev
```

### Configuración de MySQL y variables de entorno (`.env.example`)

- Plantillas de variables documentadas en `api/.env.example` y `web/.env.example` (los archivos `.env` reales están excluidos en `.gitignore`).
- Esquema MySQL 8.0 listo para importar o inspeccionar en `api/sql/schema.mysql.sql`.
- Al iniciar `npm start` (o ejecutar `npm run db:reset`) en `/api`, `asegurarEsquemaYDatosIniciales()` crea automáticamente las tablas si no existen y carga la semilla inicial de cooperativas, usuarios, catálogo y pedidos históricos si la base está vacía.
- Variables soportadas en `/api` (`api/.env.example`):
  - `MYSQL_URL` o `DATABASE_URL` (`mysql://usuario:clave@host:3306/feria_andina`), o bien `MYSQL_HOST` / `DB_HOST`, `MYSQL_PORT` / `DB_PORT`, `MYSQL_USER` / `DB_USER`, `MYSQL_PASSWORD` / `DB_PASSWORD`, `MYSQL_DATABASE` / `DB_NAME`.
  - `JWT_SECRET`: clave secreta para firma JWT HS256 (obligatoria cuando `NODE_ENV=production`).
  - `PORT`: puerto HTTP de Express (por defecto `4000`).
  - `CORS_ORIGIN`: origen permitido para CORS (ej. `http://localhost:5173`).
  - `NODE_ENV`: entorno de ejecución (`development`, `test` o `production`).
- Variables opcionales en `/web` (`web/.env.example`):
  - `VITE_API_URL`: ruta o URL base de la API (por defecto `/api`).
  - `VITE_COOPERATIVA_ID`: UUID de la cooperativa seleccionada inicialmente.

---

## 4. Comandos disponibles

### Backend (`/api`)

| Comando | Descripción |
| :--- | :--- |
| `npm run build` | Compila TypeScript hacia `api/dist/`. |
| `npm start` | Inicia la API en el puerto `4000` asegurando esquema y semilla inicial. |
| `npm run typecheck` | Verifica tipos estrictos (`tsc --noEmit`). |
| `npm run lint` | Ejecuta ESLint 9 sobre `api/src/`. |
| `npm test` | Ejecuta Vitest + Supertest (integración SQL real) y `node:test`. |
| `npm run test:coverage` | Genera el reporte nativo V8 de cobertura de líneas, ramas y funciones. |
| `npm run check` | Corre en secuencia `typecheck`, `lint` y `test` antes de abrir un PR. |
| `npm run db:reset` | Reinicia la base de desarrollo al esquema y semilla oficial (bloqueado en `production`). |

### Frontend (`/web`)

| Comando | Descripción |
| :--- | :--- |
| `npm run dev` | Inicia Vite en `http://127.0.0.1:5173` con proxy `/api` hacia `http://127.0.0.1:4000`. |
| `npm run build` | Genera el bundle estático de producción en `web/dist/`. |
| `npm run preview:ssr` | Compila y levanta el servidor local de vista previa SSR. |
| `npm run typecheck` | Verifica tipado estricto de aplicación y tests. |
| `npm run lint` | Ejecuta ESLint 9 sobre `web/src/`. |
| `npm test` | Ejecuta React Testing Library (Vitest/jsdom) y pruebas de store/servicios (`node:test`). |
| `npm run check` | Corre en secuencia `typecheck`, `lint`, `test` y `build` de producción. |

---

## 5. Estructura del proyecto

```text
Feria-Andina/
├── .agents/
│   ├── commands/              # Comandos personalizados de IA (/describir-pr)
│   └── skills/                # Skills reutilizables (nuevo-endpoint, debug-error, refactor-seguro, describir-pr)
├── .github/
│   └── workflows/ci.yml       # Pipeline de CI con permisos mínimos (contents: read)
├── api/                       # Backend REST en Node.js + Express + MySQL (mysql2)
│   ├── sql/schema.mysql.sql   # DDL físico MySQL 8.0+ (InnoDB, utf8mb4)
│   ├── src/                   # config/, routes/, validators/, middlewares/, controllers/, services/, scripts/, __tests__/
│   └── .env.example           # Plantilla segura de variables de entorno del backend
├── web/                       # Frontend en React 18 + TypeScript + Redux Toolkit + MUI / CSS Modules
│   ├── src/                   # server/ (RSC), client/ ('use client'), services/, store/, types/, __tests__/
│   └── .env.example           # Plantilla segura de variables de entorno del frontend
├── docs/                      # OpenAPI 3.0 (openapi.yaml), especificaciones técnicas y bitácoras (M2, M3, M4, M5)
├── AGENTS.md                  # Reglas de arquitectura, seguridad y checklist de calidad
├── CHANGELOG.md               # Historial de versiones (Keep a Changelog + SemVer)
└── README.md                  # Guía principal verificada en instalación limpia
```
