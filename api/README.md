# Feria Andina · API (`/api`)

Backend REST construido con Node.js (`>=22.0.0`), Express (`^4.21.1`), PostgreSQL (`pg ^8.13.1`) y TypeScript estricto (`NodeNext`, `type: "module"`).

## Arquitectura

```text
src/
├── __tests__/
│   ├── apiSeguridad.test.ts        # Pruebas de bcrypt, validación y endpoints/middlewares (node:test)
│   ├── crearPedido.unit.spec.ts    # Pruebas unitarias de crearPedido (casos borde de stock 1, 2 y 3)
│   ├── pedidos.integracion.spec.ts # Pruebas de integración Supertest + PostgreSQL real para POST /pedidos
│   └── productosCatalogo.spec.ts   # Pruebas de integración con Vitest + Supertest para GET /productos
├── app.ts                       # Configuración de Express, helmet, cors y montaje de rutas
├── server.ts                    # Arranque HTTP y apagado ordenado (SIGTERM/SIGINT)
├── config/
│   └── db.ts                    # Pool PostgreSQL, consultar() y ejecutarEnTransaccion()
├── controllers/
│   ├── autenticacionController.ts
│   ├── cooperativaController.ts
│   ├── pedidoController.ts      # Adaptadores HTTP para /pedidos
│   └── productoController.ts
├── middlewares/
│   ├── autenticacion.ts         # requerirAutenticacion, requerirRol, requerirCooperativa
│   └── errores.ts               # ErrorAplicacion y manejadorErrores centralizado
├── routes/
│   ├── autenticacionRoutes.ts   # /autenticacion/registro y /autenticacion/login
│   ├── cooperativaRoutes.ts     # /cooperativas
│   ├── productoRoutes.ts        # /productos
│   └── pedidoRoutes.ts          # /pedidos
├── services/
│   ├── autenticacionService.ts  # Registro y autenticación de credenciales
│   ├── cooperativaService.ts    # Listado, consulta y alta de cooperativas
│   ├── productoService.ts       # Lógica de catálogo y creación de productos
│   └── pedidoService.ts         # Creación transaccional de pedidos y stock
├── types/
│   └── dominio.ts               # Tipos estrictos del dominio
├── utils/
│   ├── seguridad.ts             # Hash y verificación asíncrona con bcrypt
│   └── validacion.ts            # Re-exportación compatible de validadores comunes
└── validators/
    ├── comunValidator.ts        # leerCuerpoObjeto() y leerParametroObligatorio()
    ├── pedidoValidator.ts       # Validación estructural de payloads y filtros de pedidos
    └── productoValidator.ts     # Validación de cooperativaId y pagina para GET /productos
```

## Endpoints actuales

| Método | Ruta | Protección | Servicio asociado |
| :--- | :--- | :--- | :--- |
| `GET` | `/salud` | Pública | Verificación de estado |
| `POST` | `/autenticacion/registro` | Pública | `registrarUsuario` |
| `POST` | `/autenticacion/login` | Pública | `autenticarUsuario` |
| `GET` | `/cooperativas` | Pública | `listarCooperativasActivas` |
| `GET` | `/cooperativas/:id` | Pública | `obtenerCooperativaPorId` |
| `POST` | `/cooperativas` | Auth + rol `administrador` | `crearCooperativa` |
| `GET` | `/productos` | Pública (`?cooperativaId=<int>&pagina=<int>`, 20/pág.) | `listarProductosPorCooperativa` |
| `GET` | `/productos/:id` | Pública | `obtenerProductoPorId` |
| `POST` | `/productos` | Auth + rol `cooperativa`/`administrador` + cooperativa | `crearProducto` |
| `GET` | `/pedidos` | Auth (alcance por rol + filtros/paginación) | `listarPedidos` |
| `GET` | `/pedidos/:id` | Auth (control anti-IDOR por rol) | `obtenerPedidoPorId` |
| `POST` | `/pedidos` | Auth + rol `comprador`/`administrador` | `crearPedido` |
| `PATCH` | `/pedidos/:id/estado` | Auth + máquina de estados por rol | `cambiarEstadoPedido` |

## Seguridad implementada

- **Contraseñas (`bcrypt`):** `hashearContrasena` y `verificarContrasena` en `src/utils/seguridad.ts` usan `bcrypt` asíncrono con factor de costo `12` y longitud mínima de `10` caracteres. `autenticacionService.ts` nunca devuelve `hashContrasena`.
- **SQL Injection:** Todas las consultas en `db.ts` y `services/` usan marcadores parametrizados (`$1`, `$2`, ...) sobre `pg`.
- **Transacciones:** `crearPedido` usa `ejecutarEnTransaccion` y bloqueo `SELECT ... FOR UPDATE` para validar stock y pertenencia a la `cooperativa` de forma atómica.
- **Cabeceras y límites:** `app.disable('x-powered-by')`, `helmet()`, `cors` restringido por `CORS_ORIGIN` y `express.json({ limit: '100kb' })`.
- **Errores:** `manejadorErrores` evita exponer *stack traces* y oculta mensajes internos cuando `NODE_ENV === 'production'`.
- **Nota sobre verificación de sesión:** `requerirAutenticacion` valida la presencia de encabezado `Bearer` y comprueba `req.usuario`; queda pendiente conectar la verificación criptográfica de firma/expiración de tokens o sesiones.

## Variables de entorno esperadas

Configurar en el entorno de ejecución (sin commitear ni editar `.env` desde agentes):

- `DATABASE_URL`: cadena de conexión a PostgreSQL.
- `PORT`: puerto HTTP (por defecto `4000`).
- `CORS_ORIGIN`: origen permitido para CORS (si no se define, CORS queda deshabilitado).
- `NODE_ENV`: entorno (`production` oculta detalles de errores internos).

## Scripts

```bash
npm run build      # Compila a dist/
npm start          # Ejecuta dist/server.js
npm run typecheck  # tsc --noEmit
npm run lint       # eslint src (ESLint 9 + typescript-eslint)
npm test           # Ejecuta suites Vitest (unitarias + Supertest con PostgreSQL de prueba en 5433) y node --test
```
