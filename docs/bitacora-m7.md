# Bitácora M7 · Antes y después

## Issue (https://github.com/GonzaloG18/Feria-Andina/issues/1)

- **Mi borrador:**
  > **Título:** El buscador no encuentra bien algunos productos
  >
  > Cuando un usuario escribe en el buscador palabras como `aji` o `maiz`, la búsqueda no trae nada aunque sí existan en la cooperativa. Habría que arreglar la búsqueda para que busque parecido y no falle por los acentos.

- **Prompt de revisión:**
  > Revisá este issue como si lo tuvieras que resolver vos.
  > Marcá qué falta para poder reproducirlo y qué frases son ambiguas.
  > No lo reescribas: devolveme una lista de preguntas.

- **Preguntas que devolvió la IA como editora:**
  1. *¿En qué pantalla, componente y endpoint exacto ocurre el problema (`GET /productos` o `GET /productos/buscar`)?*
  2. *¿Con qué usuario/rol y con qué datos cargados (qué cooperativa y qué nombres exactos de productos) se reproduce?*
  3. *¿Qué significa exactamente la frase ambigua «que busque parecido»? ¿Solo ignorar tildes en vocales (`á, é, í, ó, ú, ü`) o también tolerar errores de tipeo y tratar la `ñ` igual que la `n`?*
  4. *¿El problema ocurre tanto en `nombre` como en `descripcion`, y afecta también al resumen `cooperativasConProducto`?*
  5. *¿Qué respuesta HTTP y estructura JSON devuelve hoy versus qué debería devolver?*

- **Qué le sumé por la IA:**
  - Especifiqué el qué y el dónde desde el título: `[Bug] El buscador (GET /productos/buscar) devuelve 0 resultados al buscar sin tildes productos acentuados`.
  - Detallé pasos exactos y reproducibles entrando como comprador (`Ana Quispe`), buscando `maiz`, `aji` u `organica` sobre la semilla oficial de *Manos de la Quebrada* (*Maíz morado api 1kg*, *Ají molido de la Quebrada 200g*, *Quinua orgánica 1kg*).
  - Eliminé la frase ambigua *«que busque parecido»* y definí la regla exacta en los criterios de aceptación: equiparar únicamente vocales con tilde o diéresis (`áéíóúü` / `ÁÉÍÓÚÜ` ↔ `aeiouu`) tanto en `nombre` como en `descripcion` y en `cooperativasConProducto`, **preservando la letra `ñ`**.

- **Qué descarté y por qué:**
  - Descarté expandir el alcance a búsqueda difusa por distancia de edición (*fuzzy search* / errores de ortografía) y descarté convertir `ñ` en `n`. Sumar tolerancia a errores tipográficos introduciría falsos positivos y cambiaría la regla pedida; nuestro objetivo es un fix puntual y de **un solo propósito** para que quien escribe en español sin tildes encuentre los productos reales.

### Versión final publicada del Issue (`#1`)
```markdown
Título: [Bug] El buscador (GET /productos/buscar) devuelve 0 resultados al buscar sin tildes productos acentuados

## Contexto
En la vista de comprador (`Catálogo y carrito` -> `BuscadorProductos.tsx`), que consulta `GET /productos/buscar?q=<texto>` (`api/src/services/productoService.ts`), la comparación SQL con `LOWER(...) LIKE ?` distingue vocales con tilde (`á, é, í, ó, ú, ü`) de vocales sin tilde. La mayoría de las personas escribe `aji`, `maiz`, `organica` o `pimenton` sin acento.

## Pasos para reproducir
1. Levantar `/api` (`npm start`) y `/web` (`npm run dev`) con la semilla oficial e ingresar con una cuenta de comprador (ej. Ana Quispe).
2. En el campo «Buscar producto», escribir `organica` o `maiz` (sin tilde).
3. Observar la grilla de resultados o consultar directamente `GET http://127.0.0.1:4000/productos/buscar?q=organica`.

## Resultado esperado
`GET /productos/buscar` responde `200 OK` devolviendo los productos cuyo `nombre` o `descripcion` coincidan ignorando mayúsculas y tildes sobre vocales (`Quinua orgánica 1kg` para `organica`, `Maíz morado api 1kg` para `maiz`), actualizando también `cooperativasConProducto` y preservando la letra `ñ`.

## Resultado obtenido
Responde `200 OK` con `"productos": []` y `"cooperativasConProducto": []`, mostrando en pantalla «No encontramos productos que coincidan con tu búsqueda».

## Criterios de aceptación
- [x] Buscar con o sin tilde (`organica` / `ORGÁNICA`, `aji` / `ají`) devuelve exactamente los mismos productos activos y el mismo resumen de cooperativas.
- [x] La letra `ñ` se preserva como carácter propio del español y la consulta sigue siendo 100% parametrizada (`?` con `ESCAPE '!'`).
- [x] Incluye test automatizado de integración en `api/src/__tests__/pedidos.integracion.spec.ts` que falla antes del fix y pasa después.
```

---

## PR (https://github.com/GonzaloG18/Feria-Andina/pull/2 · comparación: https://github.com/GonzaloG18/Feria-Andina/compare/feat/mysql...fix/busqueda-sin-tildes)

- **Qué tuve que aclarar para que se entienda sin mí:**
  1. **Por qué se usó `REPLACE(LOWER(columna), ...)` estándar en lugar de extensiones específicas de motor:** expliqué en la descripción del PR que usar `UNACCENT()` (exclusivo de PostgreSQL) o depender de un `COLLATE` particular de servidor rompería la paridad entre MySQL 8.0 (`mysql2`) y el motor SQL local persistente usado en desarrollo/CI, además de fallar con mayúsculas acentuadas (`Á`, `É`) en entornos Linux con `LC_CTYPE=C`.
  2. **Por qué no hay riesgo de inyección SQL al construir la expresión de columna:** aclaré que `expresionColumnaSinTildes` recibe únicamente el tipo literal cerrado `'p.nombre' | 'p.descripcion'` en tiempo de compilación, mientras que el texto ingresado por el usuario viaja exclusivamente como parámetro `?` sanitizado con `ESCAPE '!'`.
  3. **Vínculo explícito y alcance único:** incluí `Closes #1` y mantuve el PR acotado únicamente a `productoService.ts`, su test de integración y la documentación del endpoint.

---

## Mensaje a Rosa

- **Borrador (antes de pasar por edición):**
  > Hola Rosa, te avisamos que desplegamos un fix en el endpoint SQL del buscador del backend para normalizar caracteres UTF-8 con tildes en las queries. Antes si un cliente hacía una request con "aji" o "maiz" sin tilde la query devolvía un array vacío por el collate y no mostraba el stock de tu cooperativa. Ahora ya matchea igual. No hace falta que toques la base de datos.

- **Versión final (79 palabras, sin jerga):**
  > Hola Rosa: cuando una persona busque tus productos en Feria Andina, ahora los va a encontrar aunque escriba sin acentos. Por ejemplo, si alguien busca «aji», «maiz» u «organica», ya van a aparecer tu ají molido, tu maíz morado y tu quinua orgánica junto con las unidades que tengas disponibles.
  >
  > Vos no tenés que hacer ni modificar nada en los productos que ya cargaste. Vas a ver esta mejora activa en la página apenas publiquemos la actualización de hoy.

- **Jerga que saqué (y qué sugerencia descarté):**
  - **Jerga eliminada:** *desplegamos un fix*, *endpoint SQL*, *backend*, *normalizar caracteres UTF-8*, *queries*, *request*, *array vacío*, *collate*, *matchea*, *base de datos* e incluso reemplacé *stock* por *«las unidades que tengas disponibles»*. También reordené el inicio para empezar por **qué cambia para sus ventas** en vez de explicar cómo lo programamos.
  - **Sugerencia de la IA descartada:** la IA sugirió cerrar el mensaje diciendo *«y muy pronto también vas a poder ver estadísticas de qué palabras buscan más tus clientes»*; lo descarté porque prometía una funcionalidad futura que el equipo no comprometió.
