import { expect, test } from 'claude-code/testing'

const TICK = '/repo/scripts/tick.py'
const COMMAND = 'python3 scripts/tick.py --dry-run && echo done'
const DELETED = { recognized: true, files: ['file.txt'], warnings: [] }
const previewed = { exitCode: 0, stdout: JSON.stringify(DELETED), stderr: '' }
const brokenPreview = { exitCode: 1, stdout: '', stderr: 'boom' }

// Stands in for the engine. `underneath` is the verdict the rules would give a Bash command. Each question
// takes the next of `answers`; with none left it is dismissed. `normalDialog` counts the times the original
// ask reached Claude Code's own dialog, which nobody answers here, so such a command never runs.
function world(on, answers: string[], { underneath = 'ask', preview = brokenPreview } = {}) {
  const asked: { question: string; options: string[] }[] = []
  const ran: string[] = []
  const normalDialog: unknown[] = []
  on('session.cwd', () => ({ value: '/repo' }))
  on('fs.read', ($, e) => {
    if (e.path === TICK) return { value: '"""Move the activity between blocks."""\n' }
    throw new Error('no file')
  })
  on('session.id', () => ({ value: 's1' }))
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => ({ value: undefined }))
  on('clock.now', () => ({ value: 0 }))
  on('classic.UserPromptSubmit', () => ({}))
  on('classic.PostToolUse', () => ({}))
  on('classic.PreToolUse', () => ({}))
  on('classic.PermissionRequest', ($, e) => { normalDialog.push(e); return {} })
  on('tool.check', ($, e) => ({ decision: e.tool === 'Bash' ? underneath : 'allow' }))
  on('process.run', () => ({ value: preview }))
  on('tool.call', ($, e) => {
    if (e.tool !== 'AskUserQuestion') {
      ran.push(e.command ?? e.file_path)
      return { result: {}, text: 'ok' }
    }
    const q = e.questions[0]
    asked.push({ question: q.question, options: q.options.map(o => o.label) })
    const answer = answers.shift()
    if (answer === undefined) throw new Error('dismissed')
    return { result: { answers: { [q.question]: answer } } }
  })
  return { asked, ran, normalDialog }
}

const prompt = ($, permission_mode = 'default') => $.classic.UserPromptSubmit({ prompt: 'go', permission_mode })
const bash = ($, command = COMMAND, description = 'Dry-run the tick') => $.tool.call({ tool: 'Bash', command, description })
const said = result => String(result.deny ?? result.text)

test('asks with the description and one sentence per step, not the command', async ($, on) => {
  const w = world(on, ['Allow once'])
  await prompt($)
  await bash($)
  expect(w.asked.length).toBe(1)
  expect(w.asked[0].question.split('\n\n')).toEqual([
    'Run: Dry-run the tick',
    '1. tick.py: Move the activity between blocks, as a dry run.',
    'Allow this command?',
  ])
  expect(w.asked[0].options).toEqual(['Allow once', 'Show full command', 'Use normal dialog', 'Deny'])
  expect(w.ran).toEqual([COMMAND])
  expect(w.normalDialog.length).toBe(0)
})

test('asks in accept-edits mode too', async ($, on) => {
  const w = world(on, ['Allow once'])
  await prompt($, 'acceptEdits')
  await bash($)
  expect(w.asked.length).toBe(1)
  expect(w.ran).toEqual([COMMAND])
})

test('Show full command asks again with the command, then allows', async ($, on) => {
  const w = world(on, ['Show full command', 'Allow once'])
  await prompt($)
  await bash($)
  expect(w.asked[1].question.includes(COMMAND)).toBe(true)
  expect(w.asked[1].options).toEqual(['Allow once', 'Use normal dialog', 'Deny'])
  expect(w.ran).toEqual([COMMAND])
})

test('Use normal dialog returns the original ask', async ($, on) => {
  const w = world(on, ['Use normal dialog'])
  await prompt($)
  await bash($)
  expect(w.normalDialog.length).toBe(1)
  expect(w.ran).toEqual([])
})

test('Deny denies with a reason', async ($, on) => {
  const w = world(on, ['Deny'])
  await prompt($)
  const result = await bash($)
  expect(said(result).includes('The user denied this command.')).toBe(true)
  expect(w.ran).toEqual([])
  expect(w.normalDialog.length).toBe(0)
})

test('text typed under Other is passed back as the reason', async ($, on) => {
  const w = world(on, ['use make dry-run instead'])
  await prompt($)
  const result = await bash($)
  expect(said(result).includes('The user denied this command and said: use make dry-run instead')).toBe(true)
  expect(w.ran).toEqual([])
})

test('a dismissed question falls back to the normal dialog', async ($, on) => {
  const w = world(on, [])
  await prompt($)
  await bash($)
  expect(w.asked.length).toBe(1)
  expect(w.normalDialog.length).toBe(1)
  expect(w.ran).toEqual([])
})

test('other tools are left alone', async ($, on) => {
  const w = world(on, ['Deny'])
  await prompt($)
  await $.tool.call({ tool: 'Write', file_path: '/repo/a', content: 'x' })
  expect(w.asked.length).toBe(0)
  expect(w.ran).toEqual(['/repo/a'])
})

test('the setting turns it off', { options: { bashSummary: false } }, async ($, on) => {
  const w = world(on, ['Allow once'])
  await prompt($)
  await bash($)
  expect(w.asked.length).toBe(0)
  expect(w.normalDialog.length).toBe(1)
  expect(w.ran).toEqual([])
})

test('a decision other than ask is left alone', async ($, on) => {
  const w = world(on, ['Deny'], { underneath: 'allow' })
  await prompt($)
  await bash($)
  expect(w.asked.length).toBe(0)
  expect(w.ran).toEqual([COMMAND])
})

test('a deny from the rules stays a deny', async ($, on) => {
  const w = world(on, ['Allow once'], { underneath: 'deny' })
  await prompt($)
  await bash($)
  expect(w.asked.length).toBe(0)
  expect(w.ran).toEqual([])
})

for (const mode of ['auto', 'plan', 'bypassPermissions', 'dontAsk']) {
  test(mode + ' mode asks nothing', async ($, on) => {
    const w = world(on, ['Allow once'])
    await prompt($, mode)
    await bash($)
    expect(w.asked.length).toBe(0)
    expect(w.ran).toEqual([])
  })
}

test('an unknown mode asks nothing', async ($, on) => {
  const w = world(on, ['Allow once'])
  await bash($)
  expect(w.asked.length).toBe(0)
  expect(w.normalDialog.length).toBe(1)
  expect(w.ran).toEqual([])
})

test('a query with no tool_use_id asks nothing', async ($, on) => {
  const w = world(on, ['Allow once'])
  await prompt($)
  const result = await $.tool.check({ tool: 'Bash', input: { command: 'ls' } })
  expect(result.decision).toBe('ask')
  expect(w.asked.length).toBe(0)
})

test('a recognised deletion gets one question that lists the files', async ($, on) => {
  const w = world(on, ['Allow once'], { preview: previewed })
  await prompt($)
  await bash($, 'rm file.txt', 'Delete a file')
  expect(w.asked.length).toBe(1)
  expect(w.asked[0].question.includes('Proposed deletions:\n\nfile.txt')).toBe(true)
  expect(w.ran).toEqual(['rm file.txt'])
})

test('a failed deletion preview script still denies', async ($, on) => {
  const w = world(on, ['Allow once'])
  await prompt($)
  await bash($, 'rm file.txt', 'Delete a file')
  expect(w.asked.length).toBe(0)
  expect(w.ran).toEqual([])
  expect(w.normalDialog.length).toBe(0)
})
