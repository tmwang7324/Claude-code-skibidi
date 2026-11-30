import { expect, test } from 'claude-code/testing'
import { steps, splitCommand, filesToRead, permissionText, scriptSentence, makeSentence } from '../hooks/steps.js'

const VAULT = '/Users/me/vault'
const TICK = VAULT + '/.github/scripts/live_activity_tick.py'
const EXAMPLE = `cd ${VAULT} && LA_PHONE_STATE='{"activity":"none"}' python3 -I .github/scripts/live_activity_tick.py --feed .github/scripts/fixtures/feed-2026-11-20.json --dry-run --force; echo "exit $?"; cd /tmp && env -i PATH=/usr/bin:/bin LA_PHONE_STATE='{"activity":"running"}' LA_UPDATE_TOKEN=x python3 -I ${TICK} --feed ${VAULT}/.github/scripts/fixtures/feed-2026-11-20.json --force; echo "exit $?"; cd ${VAULT} && python3 -I -m unittest discover -s .github/scripts -p 'test_*.py' 2>&1 >/dev/null | tail -1`
const TICK_SOURCE = '#!/usr/bin/env python3\n"""Move the Lab Hub Live Activity between blocks (lab-hub-ios ADR 0003).\n\nRuns every 20 minutes.\n"""\nimport sys\n'
const files = new Map([[TICK, TICK_SOURCE]])

test('splits on && || ; | and newlines, not inside quotes', () => {
  expect(splitCommand(`a 'x && y' && b "p | q" | c; d || e\nf`).map(s => s.text))
    .toEqual([`a 'x && y'`, `b "p | q"`, 'c', 'd', 'e', 'f'])
  expect(splitCommand('a | b').map(s => s.joiner)).toEqual(['', '|'])
})

test('a heredoc body stays with its step', () => {
  const [step] = splitCommand("git commit -F - <<'EOF'\nFirst line; two && three\n\nMore.\nEOF")
  expect(step.heredoc).toBe('First line; two && three\n\nMore.')
})

test('the example reads as three sentences', () => {
  expect(steps(EXAMPLE, { cwd: '/repo', files })).toEqual([
    'live_activity_tick.py: Move the Lab Hub Live Activity between blocks, as a dry run, forced, using feed-2026-11-20.json, setting LA_PHONE_STATE, in vault.',
    'live_activity_tick.py: Move the Lab Hub Live Activity between blocks, forced, using feed-2026-11-20.json, with a clean environment, setting PATH, LA_PHONE_STATE and LA_UPDATE_TOKEN, in tmp.',
    'unittest: Run the Python tests in .github/scripts, in vault, showing only the last line.',
  ])
})

test('it names the files whose descriptions it would use', () => {
  expect(filesToRead(EXAMPLE, '/repo')).toEqual([TICK])
  expect(filesToRead('cd LabHubCore && make dry-run', '/repo')).toEqual(['/repo/LabHubCore/Makefile'])
  expect(filesToRead('make -C sub test', '/repo')).toEqual(['/repo/sub/Makefile'])
})

test('never shows an environment value, only its name', () => {
  const text = steps('API_TOKEN=ghp_secret123 curl -s https://example.com/x').join('\n')
  expect(text.includes('ghp_secret123')).toBe(false)
  expect(text).toBe('curl: Fetch example.com, setting API_TOKEN.')
})

test('common tools get a plain sentence', () => {
  expect(steps('git commit -q -m "Feed builder: private blocks"')).toEqual(['git commit: Commit with message "Feed builder: private blocks".'])
  expect(steps("git commit -q -F - <<'EOF'\nSanitizer learns private\n\nBody.\nEOF")).toEqual(['git commit: Commit with message "Sanitizer learns private".'])
  expect(steps('cd LabHubCore && swift test --filter BlockChoice', { cwd: '/repo' })).toEqual(['swift test: Run the Swift tests, only BlockChoice, in LabHubCore.'])
  expect(steps('gh issue view 12 --json body')).toEqual(['gh issue view: Show issue #12.'])
  expect(steps('git status --short')).toEqual(['git status: Show the working tree status.'])
})

test('a make target reads its own comment, in either common style', () => {
  const makefile = '## dry-run: Print the pushes the tick would send, without sending\ndry-run:\n\tpython3 x.py\ntest: ## Run every test\n\tpython3 -m unittest\n'
  const withMake = new Map([['/repo/Makefile', makefile]])
  expect(steps('make dry-run', { cwd: '/repo', files: withMake })).toEqual(['make dry-run: Print the pushes the tick would send, without sending.'])
  expect(steps('make test', { cwd: '/repo', files: withMake })).toEqual(['make test: Run every test.'])
  expect(steps('make lint', { cwd: '/repo', files: withMake })).toEqual(['make lint: Run the make target lint.'])
})

test('script descriptions come from the first line of a docstring or header comment', () => {
  expect(scriptSentence(TICK_SOURCE)).toBe('Move the Lab Hub Live Activity between blocks')
  expect(scriptSentence('#!/bin/bash\n# Set up the Apple and GitHub steps.\nset -e\n')).toBe('Set up the Apple and GitHub steps')
  expect(scriptSentence("'''One line.'''\n")).toBe('One line')
  expect(scriptSentence('import os\n')).toBe(null)
  expect(makeSentence('## a: Do A\na:\n', 'a')).toBe('Do A')
})

test('an unknown script falls back to running it', () => {
  expect(steps('python3 tools/build.py --out x.json')).toEqual(['build.py: Run build.py, using x.json.'])
})

test('piped filters become a clause; other pipes a step of their own', () => {
  expect(steps('git log --oneline | head -5')).toEqual(['git log: Show recent commits, showing only the first 5 lines.'])
  expect(steps('cat a.json | python3 tools/fmt.py')).toEqual(['cat: Print a.json.', 'fmt.py: Run fmt.py, on the output of the step before.'])
})

test('echo separators and cd are not steps; a lone cd still shows', () => {
  expect(steps('cd /a/b && ls -la; echo ---; ls')).toEqual(['ls: List files, in b.', 'ls: List files.'])
  expect(steps('cd /a/b')).toEqual(['cd: Change to folder b.'])
})

test('long lists are capped', () => {
  const out = steps(Array.from({ length: 12 }, (_, i) => `tool${i}`).join(' && '))
  expect(out.length).toBe(9)
  expect(out[8]).toBe('+4 more steps')
})

test('the question: description, numbered steps, never the full command', () => {
  const text = permissionText({ description: 'Dry-run the tick script', command: EXAMPLE }, { cwd: '/repo', files })
  const lines = text.split('\n\n')
  expect(lines[0]).toBe('Run: Dry-run the tick script')
  expect(lines[1].startsWith('1. live_activity_tick.py: Move')).toBe(true)
  expect(text.includes('{"activity"')).toBe(false)
  expect(text.trim().endsWith('?')).toBe(true)
})

test('each step is on its own line, with a blank line between', () => {
  const text = permissionText({ description: 'Look around', command: 'ls -la && git status' })
  expect(text).toBe('Run: Look around\n\n1. ls: List files.\n\n2. git status: Show the working tree status.\n\nAllow this command?')
})

test('a deletion preview is listed in the question', () => {
  const deletions = ['Proposed deletions:', 'a.txt', 'Warning: a folder']
  const lines = permissionText({ description: 'Delete a file', command: 'rm a.txt' }, { deletions }).split('\n\n')
  expect(lines.slice(-4)).toEqual([...deletions, 'Allow this command?'])
})

test('the full-command question shows the command itself', () => {
  expect(permissionText({ description: 'List files', command: 'ls -la' }, { full: true }).includes('ls -la')).toBe(true)
})

test('a single step that matches the description is not repeated', () => {
  expect(permissionText({ command: 'ls -la' }).split('\n\n')).toEqual(['Run: ls: List files.', 'Allow this command?'])
})
