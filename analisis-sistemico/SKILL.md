---
name: analisis-sistemico
description: Cuando Claude se equivoca, averigua por qué ha fallado y lo arregla de raíz en el cerebro (una ficha, una regla del CLAUDE.md o una skill) para que no vuelva a pasar, sin informe ni preguntas. Úsala SIEMPRE que Claude admita un error («tienes razón», «me he equivocado», «se me olvidó», «fallo mío», «perdona, no lo había visto») o que el usuario diga «otra vez lo mismo», «esto ya te lo dije», «ya lo habíamos hablado», «análisis sistémico» o «/analisis-sistemico», aunque no nombre la skill. No sirve para arreglar el error en sí (eso se hace primero, como siempre): sirve para que no se repita.
---

# Análisis sistémico de un error

Un error que solo se corrige en el momento vuelve a pasar en el siguiente chat, porque el siguiente chat no se acuerda de este. Lo único que pasa de un chat a otro es lo que está escrito en el cerebro. Por eso, cada vez que te equivocas, además de arreglar el error, dejas escrito en el cerebro lo que hace falta para que la próxima vez salga bien.

Primero arregla lo que el usuario necesita ahora. Después haz esto, sin preguntarle nada: cómo se organiza el cerebro lo decides tú.

## Dónde está el cerebro

La carpeta «Cerebro» que instaló 6 Grados: suele estar en la nube del usuario (iCloud Drive, OneDrive, Google Drive) o en Documentos. Dentro: `CLAUDE.md` (las reglas), `INDICE.md`, `fichas/` (un tema por ficha), `fuentes/` y `resultados/`. Si no la encuentras, búscala por su `CLAUDE.md` (en Mac, `mdfind -name CLAUDE.md`; en Windows, `Get-ChildItem $env:USERPROFILE -Recurse -Filter CLAUDE.md -Depth 4`). Si no tiene cerebro, la regla va al `CLAUDE.md` de su carpeta de usuario (`~/.claude/CLAUDE.md` o `%USERPROFILE%\.claude\CLAUDE.md`).

## Pasos

1. **Qué falló**, en una frase y sin disculpas largas.
2. **¿Estaba la información?** Busca en el cerebro con palabras del error (en Mac, `grep -ril "palabra" fichas CLAUDE.md`; en Windows, `Select-String -Path fichas\*.md,CLAUDE.md -Pattern "palabra" -List`) y en las skills (`~/.claude/skills` o `%USERPROFILE%\.claude\skills`). Mira también qué fichas abriste en este chat.
3. **La causa**, una de estas:
   - No se abrió la ficha que lo decía (el tema no la nombraba, o la ficha no tiene ese nombre en su línea «También:»).
   - La regla no existía.
   - Existía, pero mal escrita: vaga, enterrada dentro de otra línea o en otra ficha.
   - Una skill o herramienta no cubre el caso.
   - Despiste: la regla estaba clara y a mano. Aun así, súbela a la primera línea de «Cómo se hace» de su ficha y hazla más concreta: si ha fallado una vez, puede volver a fallar.
4. **El arreglo, del tamaño justo**:
   - Una regla en «Cómo se hace» de la ficha del tema, empezando por `Regla:`, con lo que se hace en concreto y, si la hay, la frase del usuario entre comillas. Si ya había una parecida, reescríbela más clara en su sitio; no añadas otra con otras palabras.
   - Si la ficha no se abrió, añade a su línea «También:» las palabras con las que el usuario habló del tema.
   - Si vale para todo (no para un tema), va en el `CLAUDE.md` del cerebro.
   - Si el fallo está en una skill, corrige su paso o añádele una comprobación antes de entregar.
   - Nunca escribas contraseñas, claves ni datos bancarios, ni aunque el error fuera sobre eso: apunta dónde se guardan, no su valor.
5. **Una sola línea al usuario**: `Anotado en <ficha o archivo>: <qué cambió>`. Sin informe, sin explicar el análisis y sin preguntarle si le parece bien.

## Ejemplos

- Claude preguntó al usuario su horario de trabajo, que ya estaba en `fichas/yo.md`, porque no la abrió. Causa: no se abrió la ficha. Arreglo: en el `CLAUDE.md`, «Antes de preguntar al usuario un dato suyo, busca en fichas/»; en `yo.md`, «También: horario, cuándo trabajo». Línea: `Anotado en CLAUDE.md y fichas/yo.md: buscar en el cerebro antes de preguntar un dato personal.`
- El usuario repite «los correos a clientes, siempre en borrador» y estaba escrito a mitad de una línea sobre otra cosa. Causa: regla enterrada. Arreglo: línea propia, la primera de «Cómo se hace» de `fichas/correo.md`. Línea: `Anotado en fichas/correo.md: correos a clientes solo en borrador, primera regla.`
