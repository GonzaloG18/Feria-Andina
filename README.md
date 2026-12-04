# Feria Andina

Plataforma de comercio para cooperativas andinas organizada en dos paquetes independientes bajo una estructura fija:

- `/web`: Frontend en React, TypeScript estricto, Redux Toolkit y MUI con separación entre Server Components (RSC) y Client Components.
- `/api`: Backend en Node.js, Express y PostgreSQL con capa de servicios, transacciones y controles de seguridad.

## Estructura del repositorio

```text
.
├── .agents/
│   └── skills/        # Skills del proyecto (nuevo-endpoint, debug-error, refactor-seguro)
├── .gitignore         # Excluye .env, node_modules/ y compilados desde el primer commit
├── AGENTS.md          # Instrucciones y restricciones para agentes de IA
├── README.md          # Documentación general del proyecto
├── docs/              # Especificaciones api-pedidos.md, api-productos.md, web-catalogo.md y bitácoras M2/M3
├── api/               # API REST en Node.js + Express + PostgreSQL
│   ├── README.md
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
└── web/               # Frontend en React + Redux Toolkit + MUI
    ├── README.md
    ├── package.json
    ├── tsconfig.json
    └── src/
```

## Compatibilidad de versiones

| Capa | Tecnología / Paquete | Versión |
| :--- | :--- | :--- |
| Runtime | Node.js | `>= 22.0.0` (probado en `v22.20.0`) |
| Lenguaje | TypeScript | `^5.6.3` (`strict`, sin `any`) |
| `/web` | React / React DOM | `^18.3.1` |
| `/web` | Redux Toolkit / React Redux | `^2.3.0` / `^9.1.2` |
| `/web` | MUI / Emotion | `^6.1.6` / `^11.13.x` |
| `/api` | Express (`@types/express`) | `^4.21.1` (`^4.17.21`) |
| `/api` | PostgreSQL (`pg`) | `^8.13.1` (`@types/pg ^8.11.10`) |
| `/api` | `bcrypt` | `^6.0.0` (`@types/bcrypt ^5.0.2`) |
| `/api` | `helmet` / `cors` | `^8.0.0` / `^2.8.5` |
| Calidad | ESLint / `typescript-eslint` | `^9.14.0` / `^8.15.0` |
| Testing `/api` | Vitest / Supertest / PGlite | `^5.1.2` / `^7.3.2` (PostgreSQL real para integración) |
| Testing `/web` | Vitest / React Testing Library | `^5.1.2` / `^16.3.3` (`jsdom ^29.1.1`) |

## Dominio

Los nombres del dominio se mantienen en español en todo el código:

- `Cooperativa`: organización productora asociada (`id`, `nombre`, `region`, `activa`).
- `Producto`: ítem ofertado por una cooperativa (`cooperativaId`, `precioUnitario`, `stock`, `unidad`).
- `Pedido`: orden realizada por un comprador hacia una cooperativa (`estado`, `total`, `items`, `creadoEn`).
- `Usuario`: cuenta con rol `comprador`, `cooperativa` o `administrador`.

## Comandos

Ejecutar dentro de `/web` o `/api` según corresponda (solo ejecutar `npm install` cuando esté autorizado):

```bash
npm install
npm run typecheck
npm run lint
npm test
```

## Skills del proyecto (`.agents/skills/`)

- [`nuevo-endpoint`](./.agents/skills/nuevo-endpoint/SKILL.md): crea un endpoint en `/api` siguiendo el contrato de `docs/` y `api/README.md`, la capa de servicios y middlewares de seguridad.
- [`debug-error`](./.agents/skills/debug-error/SKILL.md): analiza un error con su *stack trace*, localiza la causa raíz y valida el fix con un test de regresión.
- [`refactor-seguro`](./.agents/skills/refactor-seguro/SKILL.md): refactoriza código con criterios explícitos sin cambiar su comportamiento y manteniendo los tests existentes pasando sin modificaciones.

## Flujo de trabajo con Git

- **Repositorio:** https://github.com/GonzaloG18/Feria-Andina
- **Estrategia:** una rama por tarea (`feat/...`, `fix/...`, `docs/...`) y commits chicos con Conventional Commits.
- **Seguridad desde el primer commit:** `.gitignore` excluye `.env`, `.env.*`, `node_modules/` y `dist/`.
- **Validación local previa:** probar localmente (`typecheck`, `lint`, `test`) antes de avanzar a nuevas tareas.

## Registro de cambios documentados

- Estructura inicial `/web` y `/api` con configuración TypeScript estricta.
- Capa de servicios transaccional y de autenticación (`bcrypt`) en `/api` y servicios `fetch` en `/web`.
- Regla en [AGENTS.md](./AGENTS.md) para mantener la documentación sincronizada ante cada cambio de código.
- Incorporación de `.gitignore` y reglas de flujo Git (rama por tarea, commits chicos, pruebas locales primero y confirmación previa antes de descargar o commitear).
- Actualización de `bcrypt` a `^6.0.0` (0 vulnerabilidades en `npm audit`), configuración de ESLint 9 con `typescript-eslint` (`eslint.config.mjs`) y suites iniciales de tests con `node:test` en `/api` y `/web`.
- Creación de los 3 skills del workspace en `.agents/skills/` (`nuevo-endpoint`, `debug-error`, `refactor-seguro`) con encabezados YAML y ejemplos *few-shot* del proyecto.
