import { expect, test } from 'claude-code/testing'

const TICK = '/repo/scripts/tick.py'
const SUGGESTED = [{ type: 'addRules', behavior: 'allow', destination: 'localSettings', rules: [{ toolName: 'Bash', ruleContent: 'python3 scripts/tick.py:*' }] }] as const
const request = (extra = {}) => ({
  tool_name: 'Bash',
  tool_input: { command: 'python3 scripts/tick.py --dry-run && echo done', description: 'Dry-run the tick' },
  permission_suggestions: SUGGESTED,
  cwd: '/repo',
  ...extra,
})

// Answers each question with the next of `answers`, keeping what was asked.
function world(on, answers: string[]) {
  const asked: { question: string; options: string[] }[] = []
  on('session.cwd', () => ({ value: '/repo' }))
  on('fs.read', ($, e) => {
    if (e.path === TICK) return { value: '"""Move the activity between blocks."""\n' }
    throw new Error('no file')
  })
  on('tool.call', ($, e) => {
    const q = e.questions[0]
    asked.push({ question: q.question, options: q.options.map(o => o.label) })
    const answer = answers.shift()
    if (answer === undefined) throw new Error('dismissed')
    return { result: { answers: { [q.question]: answer } } }
  })
  on('classic.PermissionRequest', () => ({}))
  return { asked }
}

test('asks with the description and one sentence per step, not the command', async ($, on) => {
  const w = world(on, ['Allow once'])
  const result = await $.classic.PermissionRequest(request())
  expect(result.decision).toEqual({ behavior: 'allow' })
  expect(w.asked[0].question.split('\n').slice(0, 2)).toEqual([
    'Run: Dry-run the tick',
    '1. tick.py: Move the activity between blocks, as a dry run.',
  ])
  expect(w.asked[0].question.includes('&&')).toBe(false)
  expect(w.asked[0].options).toEqual(['Allow once', 'Always allow Bash(python3 scripts/tick.py:*)', 'Show full command', 'Deny'])
})

test('Show full command asks again with the command, then allows', async ($, on) => {
  const w = world(on, ['Show full command', 'Allow once'])
  const result = await $.classic.PermissionRequest(request())
  expect(result.decision).toEqual({ behavior: 'allow' })
  expect(w.asked[1].question.includes('python3 scripts/tick.py --dry-run && echo done')).toBe(true)
  expect(w.asked[1].options.includes('Show full command')).toBe(false)
})

test('Always allow saves the suggested rule', async ($, on) => {
  world(on, ['Always allow Bash(python3 scripts/tick.py:*)'])
  const result = await $.classic.PermissionRequest(request())
  expect(result.decision).toEqual({ behavior: 'allow', updatedPermissions: SUGGESTED })
})

test('no suggestion, no Always allow', async ($, on) => {
  const w = world(on, ['Deny'])
  const result = await $.classic.PermissionRequest(request({ permission_suggestions: [] }))
  expect(w.asked[0].options).toEqual(['Allow once', 'Show full command', 'Deny'])
  expect(result.decision?.behavior).toBe('deny')
})

test('text typed under Other is passed back as the reason', async ($, on) => {
  world(on, ['use make dry-run instead'])
  const result = await $.classic.PermissionRequest(request())
  expect(result.decision).toEqual({ behavior: 'deny', message: 'The user denied this command and said: use make dry-run instead' })
})

test('a dismissed question falls back to the normal dialog', async ($, on) => {
  world(on, [])
  const result = await $.classic.PermissionRequest(request())
  expect(result.decision).toBe(undefined)
})

test('other tools are left alone', async ($, on) => {
  const w = world(on, ['Allow once'])
  await $.classic.PermissionRequest(request({ tool_name: 'Write', tool_input: { file_path: '/repo/a' } }))
  expect(w.asked.length).toBe(0)
})

test('the setting turns it off', { options: { bashSummary: false } }, async ($, on) => {
  const w = world(on, ['Allow once'])
  const result = await $.classic.PermissionRequest(request())
  expect(w.asked.length).toBe(0)
  expect(result.decision).toBe(undefined)
})
