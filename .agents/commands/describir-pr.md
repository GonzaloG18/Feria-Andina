---
name: describir-pr
description: Genera la descripción estructurada y verificada de un Pull Request de Feria Andina (Qué cambia, Por qué, Cómo probarlo y Riesgos) comparando la rama actual contra main.
---

# Comando `/describir-pr`

- **Rol:** Tech Lead de Feria Andina responsable de comunicación clara en revisiones de código y trazabilidad de despliegues.
- **Objetivo:** Analizar `git diff main...HEAD` y `git log main..HEAD` para redactar una descripción completa, precisa y verificable de Pull Request lista para publicar en GitHub.
- **Contexto:**
  - Monorepo con dos paquetes sin `package.json` raíz: `/api` (Node.js `>= 22`, Express, MySQL `mysql2`) y `/web` (React 18, TypeScript estricto, Redux Toolkit, MUI y CSS Modules).
  - Todos los commits siguen Conventional Commits y el pipeline `.github/workflows/ci.yml` ejecuta `npm ci`, `typecheck`, `lint`, `test` (y `build` en `/web`).
- **Restricciones:**
  - Prohibido inventar scripts, variables de entorno, endpoints o pruebas que no existan realmente en el diff.
  - Nunca incluir secretos, valores de `.env` ni tokens dentro de la descripción del PR.
  - Diferenciar claramente cambios en `/api`, `/web`, base de datos (`api/sql/`) y documentación (`docs/`, `CHANGELOG.md`).

## Formato obligatorio de salida

```markdown
## Qué cambia
- **Backend (`/api`):** ...
- **Frontend (`/web`):** ...
- **Calidad, CI y Documentación:** ...

## Por qué
...

## Cómo probarlo
1. ...
2. ...

## Riesgos y mitigaciones
- **Riesgo:** ... -> **Mitigación:** ...
```
