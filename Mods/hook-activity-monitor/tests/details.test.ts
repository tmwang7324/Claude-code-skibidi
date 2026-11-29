import { expect, test } from 'claude-code/testing'
import { bar } from '../hooks/view.js'

const viewport = { columns: 120, rows: 40 }
const pane = {
  plugin: 'hook-activity-monitor', component: 'Pane', requestId: 'hook-monitor', viewport,
  props: { title: 'Hook activity', isFocused: true, bodyColumns: 90, placement: 'inline', scroll: { offset: 0, bodyRows: 30 }, view: {} },
} as const
const band = {
  plugin: 'hook-activity-monitor', component: 'AbovePrompt', viewport,
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 10, bodyColumns: 110, scroll: { offset: 0, bodyRows: 9 }, view: {} },
} as const

function world(on) {
  const store = new Map<string, unknown>()
  const opened: any[] = []
  on('store.get', ($, e) => ({ value: store.get(e.key) }))
  on('store.set', ($, e) => { store.set(e.key, e.value); return { value: undefined } })
  on('store.keys', () => ({ value: [...store.keys()] }))
  on('session.id', () => ({ value: 's1' }))
  on('clock.now', () => ({ value: Date.UTC(2026, 10, 29, 12, 0) }))
  on('ui.open', ($, e) => { opened.push(e); return { value: { isPlaced: true } } })
  on('classic.PreToolUse', ($, e) => e.file_path === '/repo/a.swift' ? { deny: 'Read /repo/a.swift first' } : {})
  on('classic.Stop', () => ({}))
  on('tool.call', ($, e) => e.tool === 'Bash' && e.command.startsWith('swift test')
    ? { isError: true, result: {}, text: 'error: 2 tests failed' }
    : { result: {}, text: 'ok' })
  const saved = () => store.get('session:s1') as any
  return { store, opened, saved }
}

const token = 'ghp_' + 'b'.repeat(36)

test('keeps what was run, what failed and what the hook said', async ($, on) => {
  const w = world(on)
  await $.tool.call({ tool: 'Edit', file_path: '/repo/a.swift', old_string: 'a', new_string: 'b' })
  await $.tool.call({ tool: 'Read', file_path: '/repo/a.swift' })
  await $.tool.call({ tool: 'Bash', command: 'swift test' })
  await $.tool.call({ tool: 'Bash', command: 'echo ' + token })
  await $.classic.Stop({ stop_hook_active: false, last_assistant_message: 'All tests pass.' })
  const [stop, pre] = w.saved().checks
  expect(pre.message).toContain('Read /repo/a.swift first')
  expect(pre.target).toBe('/repo/a.swift')
  expect(stop.reply).toBe('All tests pass.')
  expect(stop.evidence.map(item => item.tool)).toEqual(['Edit', 'Read', 'Bash', 'Bash'])
  expect(stop.evidence[2].failed).toBe(true)
  expect(stop.evidence[2].output).toContain('2 tests failed')
  expect(JSON.stringify(w.saved())).not.toContain(token)

  await $.classic.Stop({ stop_hook_active: false, last_assistant_message: 'Nothing run.' })
  expect(w.saved().checks[0].evidence).toEqual([])
})

for (const surface of ['terminal', 'desktop', 'vscode'] as const) {
  test('pressing the line opens the details, and a check expands on ' + surface, async ($, on) => {
    const w = world(on)
    await $.tool.call({ tool: 'Bash', command: 'swift test' })
    await $.classic.Stop({ stop_hook_active: false, last_assistant_message: 'All tests pass.' })
    const line = await $.ui.mount({ ...band, surface })
    await line.press({ key: 'hook-details' })
    expect(w.opened.length).toBe(1)
    const ui = await $.ui.mount({ ...pane, surface })
    await ui.press({ key: 'check-1' })
    expect(await ui.find({ type: 'Text', text: '    ✗ Bash swift test' })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: '    Reply checked: All tests pass.' })).toBeDefined()
  })
}

for (const surface of ['terminal', 'desktop', 'vscode'] as const) {
  test('the orange bar shows only while Claude is working on ' + surface, async ($, on) => {
    world(on)
    const idle = await $.ui.mount({ ...band, surface })
    expect(await idle.find({ type: 'Text', text: bar(0) })).toBeUndefined()
    const busy = await $.ui.mount({ ...band, surface, props: { ...band.props, isWorking: true } })
    const shown = await busy.find({ type: 'Text', text: bar(0) })
    expect(shown?.props.color).toBe('#ff8c00')
  })
}

test('the bar goes right, comes back, and never changes width', async () => {
  const frames = Array.from({ length: 19 }, (_, frame) => bar(frame))
  const at = frames.map(text => text.indexOf('█'))
  expect(at).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0])
  expect(new Set(frames.map(text => text.length))).toEqual(new Set([12]))
})
