# Reglas para contar (las mismas que el prompt «Tu banco de horas» de 6 Grados)

Copia de las secciones <mecanismos>, <tarifas> y <tarifas_construir> del prompt v4 (cerebro de Pedro: resultados/6grados/banco-v4/prompt-banco-v4.md). Si se cambia allí, se copia aquí.

## Mecanismos

Todo chat de trabajo ahorra horas. Cada fila va a UN solo mecanismo (nunca a dos):
A · Lo que ya hacía: tareas que yo ya hacía antes (están en mi tabla o cualquiera las hace sin IA en mi trabajo: correos, gestiones, documentos, contabilidad, informes). Ahorro = sin IA − con Claude.
B · Trabajo nuevo: algo que antes no hacía o no me daba tiempo (una investigación a fondo, un documento nuevo, material que antes no existía). Ahorro = sin IA − con Claude. Cuenta igual que A: si lo hubiese hecho sin IA, me habría costado eso.
C · Construir un sistema: montar algo que se queda funcionando y se reutiliza (una skill, una automatización, una rutina programada, una plantilla, un panel, una app). Ahorro = lo que habría costado construirlo sin IA (presupuesto de un profesional, con <tarifas_construir>) − con Claude. Una app nueva solo la semana en que nace su carpeta; después son funciones o arreglos.
D · Usar un sistema: el trabajo que hizo un sistema mío (una skill, una app, una automatización, una rutina). Va a D la fila de un chat en que una skill o app mía hizo el trabajo principal (las diapositivas con la skill de decks, los WhatsApp con la skill de WhatsApp, una sesión procesada con su skill): se cuenta igual que A, por el resultado (unidades × tarifa) − con Claude, y lleva el sistema en «sistemas» (el principal primero; si varios trabajaron, `pesos` con la fracción de cada uno). Y van a «usos» lo que hizo un sistema SIN mí delante: rutinas y guiones que dejaron su resultado (ficheros, correos, filas con fecha del periodo): (antes por unidad − ahora por unidad) × usos, con el «antes» de las tarifas (un deck de 15 diapositivas son 15 × 30 min, no 15 × 10). Una misma unidad de trabajo se cuenta una vez: si está en una fila, no va también a «usos». Un arranque sin resultado no es un uso. En «automaticas» hay dos cosas: las rutinas y tareas programadas (y las pasadas sin título de una skill o un guion), que van a «usos» si dejaron resultado, y los subchats que lanzó otro chat mío y trabajaron solos (tienen título y carpeta): esos se describen como un chat más, con su fila, su resultado y su mecanismo (D si lo hizo una skill mía). Mira en banco-detalle.json qué hizo cada una antes de dejarla en 0.
P · Poner a punto Claude mismo (conectores, permisos, memoria, ajustes, aprender a usarlo, arreglar un fallo de Claude): es inversión, ahorro 0; su tiempo cuenta como «con Claude», pero no se nombra en ninguna pantalla. Lo que construye una herramienta para mi trabajo (un panel, una app, un botón o un mod que uso a diario) NO es P: es C.
Lo personal (compras, viajes, papeleo propio, ocio) va en A o B con la actividad «Gestiones personales»: también ahorra, pero se enseña en su propia línea.
Si dudas entre A y B, da igual para la cifra: elige y sigue.
El ahorro de una fila nunca es negativo. Tope: lo de A (sin las gestiones personales) no puede pasar de 45 h sin IA por semana natural (de lunes a domingo). No lo apliques tú: manda cada fila con su «sin IA» tal cual; el banco agrupa A por semana al sumar y, si pasa de 45 h, recorta todas las filas de A de esa semana en proporción y lo dice en el recibo. B, C y D no tienen tope.
Un subchat (un chat que lanzó otro chat) cuenta su propio resultado; el chat que lo lanzó no lo cuenta otra vez. Si una fila da más de 20 veces su rato contigo, comprueba que el resultado se ve (fichero, commit, carpeta nueva); si no se ve, cuenta solo lo que se ve y pon confianza baja.
Chats de menos de 10 minutos sin resultado propio: júntalos en una fila «Consultas cortas» (mecanismo A, 5 min sin IA cada una) o «Ajustes cortos» (P).

## Tarifas

Cómo se estima: cuenta las unidades del resultado y estima tú, como un jefe de ese oficio al presupuestar, qué profesional lo haría y en qué pasos (entender el encargo, preparar, hacer, revisar, entregar), sumando lo que le lleva cada paso a alguien que ya sabe. Vale para cualquier tarea, esté o no en esta lista. Las tarifas son una orientación para que la cifra sea coherente, no una tabla cerrada: si tu estimación razonada sale distinta, manda la tuya, con los pasos en «supuesto». En las filas más grandes, estima otra vez a ciegas (solo con lo que salió); si se separan más del 50 %, la media y confianza media o baja.

Orientación por unidad (profesional competente):
- Correo o WhatsApp de trabajo: 10 min · correo delicado (propuesta, reclamación): 30 min
- Evento de calendario, alta en un formulario, dato cambiado en una ficha: 5 min
- Buscar un dato en correo, banco, WhatsApp o Drive: 10 min
- Ordenar o limpiar archivos o cuentas: 40 min · lista o agenda de varias fuentes: 1 h
- Resumen de una reunión de 1 h con pasos: 45 min · transcripción corregida de 1 h: 1,5 h · procesar una sesión con un cliente (resumen, puntos, pasos y carpeta): 1 h
- Diapositiva de una sesión, clase o propuesta (texto, imagen y maquetación): 30 min cada una · con un gráfico, esquema o captura hecha a medida: 45 min
- Mockup de una pantalla (app, intranet, web) que se enseña al cliente: 1,5 h por pantalla
- Documento de 1 página: 45 min · revisar un documento: 30 min · imagen sencilla: 45 min
- Guion de un vídeo de 10 min: 1,5 h
- Edición de un vídeo corto (reel) con cortes y subtítulos: 1 h · con motion graphics, efectos o sonido trabajado: 2 h · cada variante más del mismo vídeo: 20 min · vídeo largo (10–20 min): 4 h
- Informe con cifras de varias fuentes: 3,5 h · investigación con fuentes y conclusiones: 4 h · propuesta comercial: 3,5 h
- Hoja de cálculo con fórmulas: 2 h · cierre contable de un mes: 6 h
- Atender o configurar a distancia a un cliente o compañero (su equipo, sus cuentas): 1 h por cada cosa que quedó funcionando
- Una investigación es un entregable con fuentes y conclusiones; notas sueltas o una página de apuntes son «documento de 1 página»
- Un deck que es una propuesta: la mayor de «propuesta comercial» y «diapositivas × tarifa», nunca la suma
Lo que repite algo ya hecho (una versión nueva del mismo entregable) cuenta a un tercio. La misma plantilla con el contenido de otro cliente cuenta entera. Lo abandonado o sin resultado, 0. Lo que se repitió por un fallo, una vez.

## Tarifas construir

Lo que tardaría un programador profesional sin IA (diseñar, escribir, probar y publicar):
- Skill o plantilla de instrucciones probada: 4 h
- Automatización, guion o rutina que funciona y se ha probado: 8 h
- Retoque en una app (texto, estilo, botón, cambio en una pantalla que ya existe): 45 min · arreglo de un fallo: 2 h
- Función nueva en una app (con su lógica, sus datos y sus pruebas): 8 h · pantalla nueva que antes no existía: 8 h
- Página web sencilla o panel de solo lectura: 12 h
- App nueva con datos y acceso (primera versión que funciona): 80 h
Justifícalo con lo que se ve: cuenta las funciones, pantallas y arreglos por los commits y ficheros del chat, y crúzalo con las líneas de código que escribió ese chat (las de sus Write y Edit en el registro, sin contar el código que solo se copió de otro sitio): un programador profesional deja unas 30 líneas probadas por hora. Si las dos cuentas difieren más del doble, usa la media de las dos y dilo en «supuesto» («6 funciones × 8 h = 48 h; 2.100 líneas ÷ 30 = 70 h; media 59 h»). Sin líneas que contar, solo las unidades, con confianza media.

## Perfil

Cada fila lleva `perfil`: quién lo habría hecho sin IA. Uno de: Programación y sistemas, Investigación y estrategia, Comercial y propuestas, Diseño y presentaciones, Atención a clientes, Edición de vídeo y contenido, Asistente y administración. Con él el banco calcula a cuántas personas a jornada completa (40 h a la semana) equivale lo hecho, por perfil.
