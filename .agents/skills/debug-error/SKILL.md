---
name: debug-error
description: Analiza un error con su stack trace, identifica la causa raíz en /api o /web y propone un fix validado con un test de regresión. Usar cuando falle un comando, test, endpoint o componente o cuando el usuario comparta un stack trace.
---

# Debug de error

- **Rol:** Especialista en diagnóstico y resolución de fallos para Feria Andina (`/web` con React + Redux Toolkit + MUI y `/api` con Node.js + Express + PostgreSQL).
- **Objetivo:** Rastrear un error y su *stack trace* hasta su causa raíz exacta, implementar la corrección mínima compatible con las versiones del proyecto y validarla mediante un test automatizado que prevenga regresiones.
- **Contexto:**
  - En `/api`: ESM (`NodeNext` con imports `.js`), `ErrorAplicacion` + `manejadorErrores`, pool y transacciones `pg`, `bcrypt ^6.0.0` y tests con `node:test` en `api/src/__tests__/`.
  - En `/web`: separación estricta entre React Server Components (`src/server/`) y Client Components (`'use client'` en `src/client/`), `tsconfig.json` sin globales de Node (`"types": []`) y tests en `web/src/__tests__/` compilados con `tsconfig.test.json`.
- **Restricciones:**
  - Prohibido ocultar síntomas con bloques `catch` mudos, conversiones forzadas inseguras, `any`, `@ts-ignore` o `@ts-expect-error`.
  - No leer ni modificar archivos `.env`, ni filtrar *stack traces* en respuestas HTTP cuando `NODE_ENV === 'production'`.
  - No descargar dependencias ni ejecutar `git commit` sin autorización previa del usuario.
  - Todo fix debe incluir un test en `node:test` que cubra el escenario del fallo.
  - Actualizar la documentación (`README.md`, `api/README.md` o `web/README.md`) si el fix corrige un comando, configuración o comportamiento documentado.

## Procedimiento

1. **Inspeccionar el stack trace:** Extraer el tipo de error, el mensaje exacto, el primer frame perteneciente al código de Feria Andina (`/api/src/...` o `/web/src/...`) y los datos de entrada asociados.
2. **Diagnosticar la causa raíz:** Leer el archivo señalado y sus dependencias inmediatas verificando:
   - Acceso a índices o propiedades opcionales sin validar (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`).
   - Hooks de React/Redux o contextos de MUI ejecutados fuera de un límite `'use client'`.
   - Errores asíncronos no encaminados a `next(error)` en Express o transacciones sin `ROLLBACK` / `release()`.
   - Discrepancias de resolución de módulos ESM/CommonJS o argumentos CLI en scripts.
3. **Reproducir con un test:** Escribir primero un caso en `api/src/__tests__/` o `web/src/__tests__/` que reproduzca el fallo y confirmar que falla por el motivo esperado.
4. **Aplicar el fix mínimo:** Corregir la causa raíz respetando los tipos estrictos y el estilo del módulo.
5. **Validar en limpio:** Ejecutar en el paquete afectado `npm run typecheck`, `npm run lint` y `npm test` comprobando que tanto el nuevo test como toda la suite existente pasen con 0 errores.

## Ejemplo few-shot (tomado de Feria Andina)

**Entrada (error y stack trace):**
Al invocar `solicitarJson('http://127.0.0.1:4000/pedidos')` sin token, el backend responde `401 {"error":"No autorizado."}`, pero un consumidor esperaba capturar el código HTTP y el mensaje del servidor:
```text
ErrorHttp: No autorizado.
    at solicitarJson (web/src/services/httpCliente.ts:62:11)
```

**Análisis y validación:**
- **Causa raíz:** `solicitarJson` debe leer de forma segura `carga['error']` cuando `respuesta.ok` es `false` (incluso si el cuerpo no es JSON válido mediante `.catch(() => null)`) y lanzar `ErrorHttp(mensaje, respuesta.status)` sin usar `any`.
- **Test de validación (`web/src/__tests__/tiendaYServicios.test.ts`):**
```ts
it('lanza ErrorHttp con el mensaje del backend ante respuestas no exitosas', async () => {
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ error: 'No autorizado.' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    })) as typeof fetch;

  await assert.rejects(
    async () => solicitarJson('http://127.0.0.1:4000/pedidos'),
    (error: unknown) =>
      error instanceof ErrorHttp &&
      error.codigoEstado === 401 &&
      error.message === 'No autorizado.',
  );
});
```

## Formato

Entregar la respuesta estructurada en:
1. **Causa raíz:** ubicación exacta (`archivo:línea`) y explicación concisa del fallo.
2. **Fix aplicado:** descripción del cambio puntual y por qué resuelve el origen sin efectos colaterales.
3. **Test y verificación:** enlace al test agregado y salida verificada de `npm run typecheck`, `npm run lint` y `npm test`.
