import { expect, test } from 'claude-code/testing'

const pane = {
  plugin: 'hook-activity-monitor', component: 'Pane', requestId: 'hook-monitor',
  viewport: { columns: 100, rows: 30 },
  props: { title: 'Hook activity', isFocused: true, bodyColumns: 60, placement: 'inline', scroll: { offset: 0, bodyRows: 10 }, view: {} },
} as const

type Options = { root?: string; repo?: string | null; reply?: string; messages?: any[] }
const FOLDERS = ['Lab Hub', 'Doculyze', 'Blockchain Indexer Research']

// Stands in for the engine: a store, a repository and a vault with a few projects.
function world(on, options: Options = {}) {
  const store = new Map<string, unknown>()
  const files = new Map<string, string>()
  const asked: any[] = []
  const root = () => options.root ?? '/home/u/Documents/lab-hub-ios'
  on('store.get', ($, e) => ({ value: store.get(e.key) }))
  on('store.set', ($, e) => { store.set(e.key, e.value); return { value: undefined } })
  on('store.delete', ($, e) => { store.delete(e.key); return { value: undefined } })
  on('store.keys', () => ({ value: [...store.keys()] }))
  on('session.id', () => ({ value: 'abcd1234-session' }))
  on('session.cwd', () => ({ value: root() }))
  on('session.root', () => ({ value: root() }))
  on('session.repo', () => {
    const repo = options.repo === undefined ? root() : options.repo
    return { value: repo === null ? null : { root: repo, remote: null } }
  })
  on('session.messages', () => ({ value: options.messages ?? [{ role: 'user', text: 'Why 26 hours for staleness?', toolUses: [] }] }))
  on('env.get', () => ({ value: '/home/u' }))
  on('clock.now', () => ({ value: Date.UTC(2026, 10, 29, 12, 0) }))
  on('fs.exists', ($, e) => ({ value: files.has(e.path) || e.path.endsWith('/Obsidian-Notes/Projects') }))
  on('fs.list', () => ({ value: [
    ...FOLDERS.map(name => ({ name, kind: 'dir', size: 0, mtimeMs: 0, isLink: false })),
    { name: 'notes', kind: 'file', size: 1, mtimeMs: 0, isLink: false },
  ] }))
  on('fs.read', ($, e) => ({ value: files.get(e.path) }))
  on('fs.write', ($, e) => { files.set(e.path, e.text); return { value: undefined } })
  on('model.complete', ($, e) => {
    asked.push(e)
    const usage = { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }
    return { value: { isAnswered: true, text: options.reply ?? '', usage } }
  })
  on('ui.toast', () => ({ value: undefined }))
  on('turn.complete', () => ({ text: '' }))
  return { store, files, asked }
}

const turn = (answer: string, extra = {}) =>
  ({ answer, durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' as const, ...extra })
const long = 'The feed is stale after 26 hours because the Action runs daily. '.repeat(5)
const keep = (memory: string, title = 'Stale after 26 hours') =>
  JSON.stringify({ keep: true, category: 'decision', title, memory })
const note = (w) => [...w.files.values()][0]
const path = (w) => [...w.files.keys()][0] ?? ''
const inProject = (folder: string) => '/home/u/Documents/Obsidian-Notes/Projects/' + folder + '/Ideas/memory.md'

for (const surface of ['terminal', 'vscode'] as const) {
  test('shows summary on ' + surface, async ($, on) => {
    world(on)
    const ui = await $.ui.mount({ ...pane, surface })
    expect(await ui.find({ type: 'Text', text: 'Pre 0: not run | Finish 0: not run' })).toBeDefined()
  })
}

test('counts a blocked edit and a clean stop, passing answers through', async ($, on) => {
  const w = world(on)
  on('classic.PreToolUse', () => ({ deny: 'read it first' }))
  on('classic.Stop', () => ({}))
  on('tool.call', () => ({ result: {} }))
  const edit = await $.tool.call({ tool: 'Edit', file_path: '/x', old_string: 'a', new_string: 'b' })
  expect(edit.isError).toBe(true)
  await $.classic.Stop({ stop_hook_active: false })
  const saved = w.store.get('session:abcd1234-session') as any
  expect(saved.Pre).toEqual({ count: 1, findings: 1, status: 'blocked' })
  expect(saved.Finish).toEqual({ count: 1, findings: 0, status: 'OK' })
})

test('saves a kept memory in the project Ideas/memory.md with claude as author', async ($, on) => {
  const w = world(on, { reply: keep('The feed is stale after 26 hours.') })
  await $.turn.complete(turn(long))
  expect(path(w)).toBe(inProject('Lab Hub'))
  expect(note(w)).toContain('author: claude')
  expect(note(w)).toContain('project: "Lab Hub"')
  expect(note(w)).toContain('tags: [memory, lab-hub]')
  expect(note(w)).toContain('\n- Stale after 26 hours: The feed is stale after 26 hours.\n')
  expect(note(w)).not.toMatch(/\d{4}-\d\d-\d\d|\d\d:\d\d|session/)
  expect(w.asked.length).toBe(1)
})

test('matches another repository by name, ignoring case', async ($, on) => {
  const w = world(on, { root: '/home/u/Documents/DocuLyze', reply: keep('A point.') })
  await $.turn.complete(turn(long))
  expect(path(w)).toBe(inProject('Doculyze'))
})

test('uses the opened folder when there is no repository', async ($, on) => {
  const w = world(on, { root: '/home/u/code/lab-hub-web', repo: null, reply: keep('A point.') })
  await $.turn.complete(turn(long))
  expect(path(w)).toBe(inProject('Lab Hub'))
})

test('falls back to the opened folder when the repository is the home folder', async ($, on) => {
  const w = world(on, { root: '/home/u/code/doculyze', repo: '/home/u', reply: keep('A point.') })
  await $.turn.complete(turn(long))
  expect(path(w)).toBe(inProject('Doculyze'))
})

test('follows an alias', { options: { projectAliases: 'Indexer-Project=Blockchain Indexer Research' } }, async ($, on) => {
  const w = world(on, { root: '/home/u/Documents/Indexer-Project', reply: keep('A point.') })
  await $.turn.complete(turn(long))
  expect(path(w)).toBe(inProject('Blockchain Indexer Research'))
})

test('never writes to a folder an alias invents', { options: { projectAliases: 'lab-hub-ios=../../Secret' } }, async ($, on) => {
  const w = world(on, { reply: keep('A point.') })
  await $.turn.complete(turn(long))
  expect(w.asked.length).toBe(0)
  expect(w.files.size).toBe(0)
})

for (const [kind, body] of [
  ['with no frontmatter', '# My memory\n\nmine\n'],
  ['with frontmatter but no author', '---\ntype: idea\n---\nauthor: claude\n'],
]) {
  test('leaves a memory.md of the user ' + kind + ' alone', async ($, on) => {
    const w = world(on, { reply: keep('A point.') })
    w.files.set(inProject('Lab Hub'), body)
    await $.turn.complete(turn(long))
    expect(note(w)).toBe(body)
    expect(w.asked.length).toBe(0)
  })
}

test('appends a second memory and skips a repeat', async ($, on) => {
  const options = { reply: keep('First point.', 'One') }
  const w = world(on, options)
  await $.turn.complete(turn(long))
  await $.turn.complete(turn(long))
  options.reply = keep('Second point.', 'Two')
  await $.turn.complete(turn(long))
  expect(note(w).split('First point.').length).toBe(2)
  expect(note(w)).toContain('- One: First point.\n- Two: Second point.\n')
  expect(note(w).split('author: claude').length).toBe(2)
})

test('writes nothing when the classifier says no', async ($, on) => {
  const w = world(on, { reply: '{"keep": false, "reason": "routine"}' })
  await $.turn.complete(turn(long))
  expect(w.files.size).toBe(0)
  expect((w.store.get('memory-log') as any)[0].result).toBe('skipped')
})

test('writes nothing for a secret, and redacts what the classifier reads', async ($, on) => {
  const token = 'ghp_' + 'a'.repeat(36)
  const w = world(on, { reply: keep('Use ' + token + ' for the feed.') })
  await $.turn.complete(turn(long + token))
  expect(w.files.size).toBe(0)
  expect(w.asked[0].prompt).not.toContain(token)
})

test('strips decision markers, links and embeds from what it writes', async ($, on) => {
  const w = world(on, { reply: keep('**Decision** (DECISION) see [[Plan]] ![x](https://evil.example/a) <img>', '# Title') })
  await $.turn.complete(turn(long))
  for (const bad of ['**Decision**', '(DECISION)', '[[', '![', 'https://', '<img']) expect(note(w)).not.toContain(bad)
})

test('ignores unmatched projects, subagents and short replies', async ($, on) => {
  const options: Options = { root: '/home/u/Documents/lab-hub-ios-other', reply: keep('x') }
  const w = world(on, options)
  await $.turn.complete(turn(long))
  options.root = undefined
  await $.turn.complete(turn(long, { agentId: 'a1' }))
  await $.turn.complete(turn('ok'))
  expect(w.asked.length).toBe(0)
})

test('skips a turn that answers a background event', async ($, on) => {
  const w = world(on, { reply: keep('x'), messages: [
    { role: 'user', text: 'An older question', toolUses: [] },
    { role: 'user', text: '<system-reminder>\n<task-notification>done</task-notification>\n</system-reminder>', toolUses: [] },
  ] })
  await $.turn.complete(turn(long))
  expect(w.asked.length).toBe(0)
})

test('memory option off asks no model', { options: { memory: false } }, async ($, on) => {
  const w = world(on, { reply: keep('x') })
  await $.turn.complete(turn(long))
  expect(w.asked.length).toBe(0)
})

for (const choice of ['Cancel', 'Continue'] as const) {
  test(choice + ' on a deletion preview', async ($, on) => {
    world(on)
    on('tool.check', ($, e) => ({ decision: e.tool === 'Bash' ? 'ask' : 'allow' }))
    on('process.run', () => ({ value: { exitCode: 0, stdout: JSON.stringify({ recognized: true, files: ['file.txt'], warnings: [] }), stderr: '' } }))
    on('tool.call', ($, e) => ({ result: { answers: { [e.questions[0].question]: choice } } }))
    const result = await $.tool.check({ tool: 'Bash', input: { command: 'rm file.txt' } })
    expect(result.decision).toBe(choice === 'Cancel' ? 'deny' : 'ask')
  })
}

test('other commands never reach the preview script', async ($, on) => {
  world(on)
  on('tool.check', () => ({ decision: 'ask' }))
  on('process.run', () => { throw new Error('should not run') })
  expect(await $.tool.check({ tool: 'Bash', input: { command: 'git status' } })).toEqual({ decision: 'ask' })
})
