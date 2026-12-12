// cerrar-chat: un botón «Cerrar chat» encima del cuadro de escribir.
// Al pulsarlo, lanza en este chat la skill «cerrar» que viene con este mod
// (o, si no la encuentra, la c-cerrar del cerebro), sin teclear nada.
import type { EngineInterface, Register } from 'claude-code'

// Por orden: la skill del mod, la misma sin prefijo, la del cerebro de Pedro.
const SKILLS = ['cerrar-chat:cerrar', 'cerrar', 'c-cerrar']
const PEDIDO = 'Cierra este chat con la skill «cerrar» (guarda lo aprendido y sácalo de ACTIVOS).'
let enMarcha = false

// Si el ordenador va saturado y el chat no contesta dos veces, la app deja de pedir
// el botón y no vuelve a hacerlo sola. Este aviso hace que lo pida otra vez.
const REPINTAR_CADA_MS = 30_000

async function cerrar($: EngineInterface) {
  if (enMarcha) return
  enMarcha = true
  $.ui.toast('Cerrando el chat…')
  try {
    const nombres = (await $.command.list()).map((c: { name: string }) => c.name)
    const skill = SKILLS.find(s => nombres.includes(s))
    if (skill !== undefined) {
      await $.command.run({ command: skill })
      return
    }
    // Ninguna sale como comando: se pide con palabras, como si lo escribiera la persona.
    await $.prompt.submit({ text: PEDIDO, asUser: true })
  } catch {
    $.ui.toast('No se pudo lanzar el cierre: escribe «cerrar»')
  } finally {
    enMarcha = false
  }
}

export const register: Register = on => {
  on('session.start', ($, e, next) => {
    $.clock.every(REPINTAR_CADA_MS, () => $.ui.invalidate('ui.render'))
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    const { Box, Button } = $.ui.resolve(e)
    return (
      <Box>
        <Button key="cerrar-chat" label="Cerrar chat" onPress={() => cerrar($)} />
      </Box>
    )
  })
}
