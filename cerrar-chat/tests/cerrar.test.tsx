import { expect, test } from 'claude-code/testing'

const BANDA = { plugin: 'cerrar-chat', surface: 'desktop', component: 'AbovePrompt' } as const
const PROPS = { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 10 }
const cmd = (name: string) => ({ name, description: '', source: 'plugin' })

async function pulsar($: any, on: any, comandos: string[]) {
  const lanzados: string[] = []
  const enviados: string[] = []
  on('command.list', () => ({ value: comandos.map(cmd) }) as never)
  on('command.run', (_: unknown, e: { command: string }) => {
    lanzados.push(e.command)
    return { text: '' }
  })
  on('prompt.submit', (_: unknown, e: { text: string }) => {
    enviados.push(e.text)
    return { text: e.text } as never
  })
  const ui = await $.ui.mount({ ...BANDA, props: PROPS })
  await ui.press({ key: 'cerrar-chat' })
  await ui.unmount()
  return { lanzados, enviados }
}

test('lanza la skill cerrar del mod si está', async ($, on) => {
  const r = await pulsar($, on, ['c-cerrar', 'cerrar-chat:cerrar'])
  expect(r.lanzados).toEqual(['cerrar-chat:cerrar'])
  expect(r.enviados).toEqual([])
})

test('sin la del mod, usa c-cerrar del cerebro', async ($, on) => {
  const r = await pulsar($, on, ['c-cerrar'])
  expect(r.lanzados).toEqual(['c-cerrar'])
})

test('sin ninguna, lo pide con palabras', async ($, on) => {
  const r = await pulsar($, on, [])
  expect(r.lanzados).toEqual([])
  expect(r.enviados.length).toBe(1)
  expect(r.enviados[0]).toContain('cerrar')
})

test('con una encuesta en la banda no se pinta', async $ => {
  const ui = await $.ui.mount({ ...BANDA, props: { ...PROPS, hasSurvey: true } as never })
  expect(await ui.find({ type: 'Button' })).toBeUndefined()
  await ui.unmount()
})

// Si el ordenador va saturado, la app deja de pedir el botón: el mod tiene que avisar él.
test('al arrancar programa el aviso que hace volver el botón', async ($, on) => {
  const periodos: number[] = []
  on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }) as never)
  on('clock.every', (_: unknown, e: { ms: number }) => {
    periodos.push(e.ms)
    return { deny: 'en la prueba no hace falta que suene' } as never
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true } as never)
  expect(periodos).toEqual([30_000])
})
