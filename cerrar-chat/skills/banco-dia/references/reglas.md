# Reglas para contar (las mismas que el prompt «Tu banco de horas» de 6 Grados)

Copia de las secciones <mecanismos>, <tarifas> y <tarifas_construir> del prompt v4 (cerebro de Pedro: resultados/6grados/banco-v4/prompt-banco-v4.md). Si se cambia allí, se copia aquí.

## Mecanismos

Todo chat de trabajo ahorra horas. Cada fila va a UN solo mecanismo (nunca a dos):
A · Lo que ya hacía: tareas que yo ya hacía antes (están en mi tabla o cualquiera las hace sin IA en mi trabajo: correos, gestiones, documentos, contabilidad, informes). Ahorro = sin IA − con Claude.
B · Trabajo nuevo: algo que antes no hacía o no me daba tiempo (una investigación a fondo, un documento nuevo, material que antes no existía). Ahorro = sin IA − con Claude. Cuenta igual que A: si lo hubiese hecho sin IA, me habría costado eso.
C · Construir un sistema: montar algo que se queda funcionando y se reutiliza (una skill, una automatización, una rutina programada, una plantilla, un panel, una app). Ahorro = lo que habría costado construirlo sin IA (presupuesto de un profesional, con <tarifas_construir>) − con Claude. Una app nueva solo la semana en que nace su carpeta; después son funciones o arreglos.
D · Usar un sistema: cada vez que un sistema mío hace una unidad de trabajo, ahorra (antes por unidad − ahora por unidad) × usos. Si lo usé DENTRO de un chat, ese chat ya está en A o B con su cuenta (la cuenta de A ya es «antes − ahora»): no lo sumes otra vez. Aquí solo van los usos SIN mí delante: sesiones automáticas («automaticas»), rutinas y guiones que dejaron su resultado (ficheros, correos, filas con fecha del periodo). Un arranque sin resultado no es un uso. Sin evidencia, 0.
P · Poner a punto Claude mismo (conectores, permisos, memoria, ajustes, aprender a usarlo, arreglar un fallo de Claude): es inversión, ahorro 0; se enseña su tiempo aparte. Lo que construye una herramienta para mi trabajo (un panel, una app, un botón o un mod que uso a diario) NO es P: es C.
Lo personal (compras, viajes, papeleo propio, ocio) va en A o B con la actividad «Gestiones personales»: también ahorra, pero se enseña en su propia línea.
Si dudas entre A y B, da igual para la cifra: elige y sigue.
El ahorro de una fila nunca es negativo. Tope: lo de A (sin las gestiones personales) no puede pasar de 45 h sin IA por semana; si pasa, recorta el «sin IA» de cada fila de A en proporción, cada una de las tres cifras por separado, y dilo. C y B no tienen tope.
Un subchat (un chat que lanzó otro chat) cuenta su propio resultado; el chat que lo lanzó no lo cuenta otra vez. Si una fila da más de 20 veces su rato contigo, comprueba que el resultado se ve (fichero, commit, carpeta nueva); si no se ve, confianza baja y la cifra prudente al mínimo de su tarifa.
Chats de menos de 10 minutos sin resultado propio: júntalos en una fila «Consultas cortas» (mecanismo A, 5 min sin IA cada una) o «Ajustes cortos» (P).

## Tarifas

Sin IA, de prudente a optimista:
- Correo o WhatsApp de trabajo: 5 – 15 min · correo delicado (propuesta, reclamación): 20 – 40 min
- Evento de calendario, alta en un formulario, dato cambiado en una ficha: 3 – 10 min
- Buscar un dato en correo, banco, WhatsApp o Drive: 5 – 15 min
- Ordenar o limpiar archivos o cuentas: 20 – 60 min · lista o agenda de varias fuentes: 30 – 90 min
- Resumen de una reunión de 1 h con pasos: 30 – 60 min · transcripción corregida de 1 h: 1 – 2 h
- Diapositiva con texto e imagen: 10 – 20 min cada una · documento de 1 página: 30 – 60 min · revisar un documento: 20 – 45 min
- Guion de un vídeo de 10 min: 1 – 2 h · edición de un vídeo corto: 1 – 2 h · imagen sencilla: 30 – 60 min
- Informe con cifras de varias fuentes: 2 – 5 h · investigación con fuentes y conclusiones: 2 – 6 h · propuesta comercial: 2 – 5 h
- Hoja de cálculo con fórmulas: 1 – 3 h · cierre contable de un mes: 4 – 8 h
- Atender o configurar a distancia a un cliente o compañero (su equipo, sus cuentas): 30 min – 2 h por cada cosa que quedó funcionando
- Una investigación es un entregable con fuentes y conclusiones; notas sueltas o una página de apuntes son «documento de 1 página»
- Un deck: si es una propuesta, la mayor de «propuesta comercial» y «diapositivas × tarifa», nunca la suma
Lo que repite algo ya hecho (una versión nueva, la misma plantilla para otro cliente) cuenta a un tercio. Lo abandonado o sin resultado, 0. Lo que se repitió por un fallo, una vez.

## Tarifas construir

Lo que costaría que lo construyera un profesional sin IA:
- Skill o plantilla de instrucciones probada: 2 – 6 h
- Automatización, guion o rutina que funciona y se ha probado: 4 – 12 h
- Retoque en una app (texto, estilo, botón, cambio en una pantalla que ya existe): 30 min – 1 h · arreglo de un fallo: 1 – 3 h
- Página web sencilla o panel de solo lectura: 6 – 16 h · pantalla nueva que antes no existía en una app: 4 – 12 h
- App nueva con datos y acceso (primera versión que funciona): 40 – 120 h

## Perfil

Cada fila lleva `perfil`: quién lo habría hecho sin IA. Uno de: Programación y sistemas, Investigación y estrategia, Comercial y propuestas, Diseño y presentaciones, Atención a clientes, Edición de vídeo y contenido, Asistente y administración. Con él el banco calcula a cuántas personas a jornada completa (40 h a la semana) equivale lo hecho, por perfil.
