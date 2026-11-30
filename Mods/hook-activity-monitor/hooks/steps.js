// A Bash command as a few plain sentences, one per step, for the permission question.
//
// Pure: no `$` and no I/O. The hook asks `filesToRead` which scripts and Makefiles a command names,
// reads them, and passes their text in, so a script's own docstring or a make target's own comment
// can say what the step does. An environment value is never shown (only its name), since it can
// hold a token. The full command is always one tap away in the dialog.

const MAX_STEPS = 8
const MAX_LINE = 220
const MAX_FULL = 3000

const INTERPRETERS = new Set(['python', 'python3', 'node', 'bash', 'sh', 'zsh', 'ruby', 'perl', 'deno', 'bun', 'tsx'])
// How many words after the program name make up its subcommand.
const SUBCOMMANDS = { git: 1, gh: 2, swift: 1, make: 0, npm: 1, pnpm: 1, yarn: 1, cargo: 1, go: 1, docker: 1, brew: 1, claude: 2, kubectl: 1 }
// Short options that take the next word as their value, per program (others are switches).
const SHORT_VALUES = {
  git: 'Cc', 'git commit': 'mFC', unittest: 'spt', head: 'n', tail: 'n', grep: 'efABCm', rg: 'egtABC',
  make: 'Cfj', curl: 'oHdXuA', find: '', sed: 'e', jq: '', cut: 'dfc', xargs: 'In',
}
const MODES = { 'dry-run': 'as a dry run', force: 'forced', quiet: 'quietly', verbose: 'verbosely', all: 'for everything', help: 'showing its help' }
const WRAPPERS = new Set(['sudo', 'time', 'nohup', 'command', 'exec'])
const QUIET = new Set(['echo', 'printf', 'true', ':'])

const basename = path => String(path).replace(/\/+$/, '').split('/').pop() || String(path)
const clip = (text, limit) => (text.length > limit ? text.slice(0, limit - 1) + '…' : text)
const cap = text => text.charAt(0).toUpperCase() + text.slice(1)
const trimEnd = text => String(text).trim().replace(/[.:;,]+$/, '')
const listed = items => (items.length < 2 ? items.join('') : items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1])
const escapeRe = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function normalize(path) {
  const out = []
  for (const part of path.split('/')) {
    if (!part || part === '.') continue
    if (part === '..') out.pop()
    else out.push(part)
  }
  return '/' + out.join('/')
}

// An absolute path for `path` seen from `dir`, or null when it can't be known (no cwd, or `~`).
function resolve(dir, path) {
  if (!path || path.startsWith('~') || path.includes('$')) return null
  if (path.startsWith('/')) return normalize(path)
  return dir ? normalize(dir + '/' + path) : null
}

// ---------- splitting ----------

/** The command split on && || ; | and newlines, outside quotes, $( ) and heredoc bodies. */
export function splitCommand(command) {
  const out = []
  let current = ''
  let joiner = ''
  let quote = null
  let depth = 0
  let pending = []
  let heredoc
  const flush = next => {
    if (current.trim()) out.push({ text: current.trim(), joiner, ...(heredoc !== undefined ? { heredoc } : {}) })
    current = ''
    joiner = next
    heredoc = undefined
  }
  for (let i = 0; i < command.length; i++) {
    const c = command[i]
    if (quote) {
      if (c === '\\' && quote === '"') { current += c + (command[++i] ?? ''); continue }
      if (c === quote) quote = null
      current += c
      continue
    }
    if (c === '\\') { current += c + (command[++i] ?? ''); continue }
    if (c === "'" || c === '"') { quote = c; current += c; continue }
    if (c === '(') depth++
    if (c === ')') depth = Math.max(0, depth - 1)
    if (depth > 0) { current += c; continue }
    if (c === '<' && command[i + 1] === '<' && command[i + 2] !== '<') {
      const m = /^<<-?\s*(['"]?)([A-Za-z_][\w-]*)\1/.exec(command.slice(i))
      if (m) { pending.push(m[2]); current += m[0]; i += m[0].length - 1; continue }
    }
    if (c === '\n') {
      if (pending.length) {
        // each heredoc body runs to its closing word on a line of its own, and stays with this step
        const lines = command.slice(i + 1).split('\n')
        let used = 0
        const bodies = []
        for (const word of pending) {
          const end = lines.findIndex((line, n) => n >= used && line.trim() === word)
          const stop = end === -1 ? lines.length : end
          bodies.push(lines.slice(used, stop).join('\n'))
          used = stop + 1
        }
        heredoc = bodies[0]
        pending = []
        i += lines.slice(0, used).join('\n').length + (used > 0 ? 1 : 0)
        i = Math.min(i, command.length) - 1
        flush(';')
        i++
        continue
      }
      flush(';')
      continue
    }
    const two = command.slice(i, i + 2)
    if (two === '&&' || two === '||') { flush(two); i++; continue }
    if (c === ';') { flush(';'); continue }
    if (c === '|' && command[i - 1] !== '>') { flush('|'); if (command[i + 1] === '&') i++; continue }
    current += c
  }
  flush('')
  return out
}

/** Shell words, quotes removed, redirections and heredoc markers dropped. */
function words(text) {
  const out = []
  const re = /(?:[^\s'"\\]|\\.|'[^']*'|"(?:[^"\\]|\\.)*")+/g
  let skipNext = false
  let m
  while ((m = re.exec(text))) {
    const raw = m[0]
    if (skipNext) { skipNext = false; continue }
    if (/^\d*(>>?|<)$/.test(raw)) { skipNext = true; continue } // `>` then its target
    if (/^\d*(>>?|<|>&)/.test(raw) || raw.startsWith('<<')) continue // `>/dev/null`, `2>&1`, `<<'EOF'`
    out.push(raw.replace(/'([^']*)'|"((?:[^"\\]|\\.)*)"/g, (_, a, b) => a ?? b.replace(/\\(.)/g, '$1')).replace(/\\(.)/g, '$1'))
  }
  return out
}

const isFlag = word => /^-/.test(word) && word !== '-'
const isAssignment = word => /^[A-Za-z_][A-Za-z0-9_]*=/.test(word)

// ---------- reading one step ----------

// What one step is: who runs, under which name, with which options.
function parse(text) {
  const w = words(text)
  const sets = []
  let cleanEnv = false
  let i = 0
  for (;;) {
    while (i < w.length && isAssignment(w[i])) sets.push(w[i++].split('=')[0])
    if (w[i] === 'env') {
      i++
      while (i < w.length && isFlag(w[i])) {
        if (w[i] === '-i' || w[i] === '--ignore-environment') cleanEnv = true
        if (w[i] === '-u') i++
        i++
      }
      continue
    }
    if (w[i] === 'timeout') { i += 2; continue }
    if (WRAPPERS.has(w[i])) { i++; continue }
    break
  }
  if (i >= w.length) return { sets, cleanEnv, program: null }

  const program = basename(w[i++])
  let label = program
  let key = program
  let script = null
  let module = null
  if (INTERPRETERS.has(program)) {
    while (i < w.length && /^-[A-Za-z]+$/.test(w[i]) && w[i] !== '-m' && w[i] !== '-c') i++ // -I, -u, -E
    if (w[i] === '-m') { module = w[i + 1] ?? ''; label = key = module; i += 2 }
    else if (w[i] === '-c') { label = program; key = 'inline'; i = w.length }
    else if (i < w.length && !isFlag(w[i])) { script = w[i++]; label = key = basename(script) }
  } else if (program in SUBCOMMANDS) {
    const takes = SHORT_VALUES[program] ?? ''
    let want = SUBCOMMANDS[program]
    const sub = []
    while (i < w.length && want > 0) {
      if (/^-[A-Za-z]$/.test(w[i]) && takes.includes(w[i][1])) { i += 2; continue }
      if (isFlag(w[i])) break
      sub.push(w[i++])
      want--
    }
    if (sub.length) label = key = program + ' ' + sub.join(' ')
  }

  const takes = SHORT_VALUES[key] ?? SHORT_VALUES[program] ?? ''
  const long = new Map()
  const short = new Map()
  const positional = []
  while (i < w.length) {
    const word = w[i]
    if (/^--[A-Za-z]/.test(word)) {
      const [name, inline] = word.slice(2).split(/=(.*)/s)
      const value = inline ?? (!(name in MODES) && w[i + 1] !== undefined && !isFlag(w[i + 1]) ? w[++i] : true)
      long.set(name, value)
    } else if (/^-\d+$/.test(word)) {
      short.set('n', word.slice(1))
    } else if (/^-[A-Za-z]$/.test(word) && takes.includes(word[1]) && w[i + 1] !== undefined) {
      short.set(word[1], w[++i])
    } else if (/^-[A-Za-z]+$/.test(word)) {
      for (const letter of word.slice(1)) short.set(letter, true)
    } else if (!isFlag(word)) {
      positional.push(word)
    }
    i++
  }
  return { sets, cleanEnv, program, label, key, script, module, long, short, positional }
}

const fileHint = word => (word.includes('/') ? basename(word) : word)
const shortText = word => (/\s/.test(word) || word.length > 40 ? null : word)

// Plain sentences for tools everyone uses, from the parsed step. null: no phrase for it.
const PHRASES = {
  'git commit': s => {
    const message = typeof s.short.get('m') === 'string' ? s.short.get('m')
      : s.short.get('F') === '-' || s.long.get('file') === '-' ? (s.heredoc ?? '').split('\n')[0] : null
    return message ? `Commit with message "${clip(message.trim(), 90)}"` : 'Commit'
  },
  'git status': () => 'Show the working tree status',
  'git log': () => 'Show recent commits',
  'git diff': s => 'Show changes' + (s.positional.length ? ' against ' + s.positional.join(' ') : ''),
  'git add': s => 'Stage ' + (s.positional.length ? listed(s.positional.map(fileHint)) : 'changes'),
  'git push': s => 'Push' + (s.positional.length ? ' to ' + s.positional.join(' ') : '') + (s.long.has('force') || s.short.has('f') ? ' (force)' : ''),
  'git pull': () => 'Pull from the remote',
  'git fetch': s => 'Fetch ' + (s.positional.join(' ') || 'from the remote'),
  'git merge': s => 'Merge ' + (s.positional.join(' ') || 'a branch'),
  'git checkout': s => 'Switch to ' + (s.positional.join(' ') || 'a branch'),
  'git switch': s => 'Switch to ' + (s.positional.join(' ') || 'a branch'),
  'git show': s => 'Show ' + (s.positional.join(' ') || 'the last commit'),
  'git branch': () => 'List or change branches',
  'git rev-parse': s => 'Look up ' + (s.positional.join(' ') || 'a commit'),
  'git stash': () => 'Stash changes',
  'git reset': s => 'Reset' + (s.long.has('hard') ? ' (hard, discarding changes)' : '') + (s.positional.length ? ' to ' + s.positional.join(' ') : ''),
  'git rm': s => 'Remove ' + listed(s.positional.map(fileHint)) + ' from git',
  'gh issue view': s => `Show issue #${s.positional[0] ?? '?'}`,
  'gh issue list': () => 'List issues',
  'gh issue create': () => 'Create an issue',
  'gh issue close': s => `Close issue #${s.positional[0] ?? '?'}`,
  'gh issue comment': s => `Comment on issue #${s.positional[0] ?? '?'}`,
  'gh issue edit': s => `Edit issue #${s.positional[0] ?? '?'}`,
  'gh pr view': s => 'Show pull request' + (s.positional[0] ? ` #${s.positional[0]}` : ''),
  'gh pr list': () => 'List pull requests',
  'gh pr create': () => 'Open a pull request',
  'gh pr checks': () => 'Show the pull request checks',
  'gh api': s => 'Call the GitHub API' + (s.positional[0] ? ' at ' + s.positional[0] : ''),
  'swift test': s => 'Run the Swift tests' + (typeof s.long.get('filter') === 'string' ? ', only ' + s.long.get('filter') : ''),
  'swift build': () => 'Build the Swift package',
  'swift run': s => 'Run ' + (s.positional[0] ?? 'the package'),
  'npm test': () => 'Run the npm tests',
  'npm install': () => 'Install packages',
  'npm run': s => 'Run the npm script ' + (s.positional[0] ?? ''),
  'claude plugin': s => cap(s.positional[0] ?? 'manage') + ' the plugin',
  unittest: s => 'Run the Python tests' + (typeof s.short.get('s') === 'string' ? ' in ' + s.short.get('s') : ''),
  inline: s => `Run inline ${s.program} code`,
  ls: s => 'List files' + (s.positional.length ? ' in ' + listed(s.positional.map(fileHint)) : ''),
  cat: s => 'Print ' + (listed(s.positional.map(fileHint)) || 'its input'),
  grep: s => `Search for "${clip(s.positional[0] ?? '', 40)}"` + (s.positional.length > 1 ? ' in ' + listed(s.positional.slice(1).map(fileHint)) : ''),
  rg: s => `Search for "${clip(s.positional[0] ?? '', 40)}"` + (s.positional.length > 1 ? ' in ' + listed(s.positional.slice(1).map(fileHint)) : ''),
  head: s => `Show the first ${s.short.get('n') ?? 10} lines of ` + (listed(s.positional.map(fileHint)) || 'its input'),
  tail: s => `Show the last ${s.short.get('n') ?? 10} lines of ` + (listed(s.positional.map(fileHint)) || 'its input'),
  wc: s => 'Count ' + (s.short.has('l') ? 'lines' : 'lines, words and bytes') + (s.positional.length ? ' in ' + listed(s.positional.map(fileHint)) : ''),
  find: s => 'Find files' + (s.positional[0] ? ' in ' + fileHint(s.positional[0]) : ''),
  mkdir: s => 'Create folder ' + listed(s.positional.map(fileHint)),
  touch: s => 'Create ' + listed(s.positional.map(fileHint)),
  cp: s => `Copy ${listed(s.positional.slice(0, -1).map(fileHint))} to ${fileHint(s.positional.at(-1) ?? '?')}`,
  mv: s => `Move ${listed(s.positional.slice(0, -1).map(fileHint))} to ${fileHint(s.positional.at(-1) ?? '?')}`,
  rm: s => 'Delete ' + listed(s.positional.map(fileHint)),
  curl: s => 'Fetch ' + (/^https?:\/\/([^/:?#]+)/.exec(s.positional.find(p => /^https?:/.test(p)) ?? '')?.[1] ?? 'a URL'),
  open: s => 'Open ' + listed(s.positional.map(fileHint)),
  sed: () => 'Rewrite text with sed',
  xcodegen: () => 'Generate the Xcode project',
  xcodebuild: () => 'Build with Xcode',
}

// What a filter after a pipe does to the step before it, or null if it isn't a filter.
const FILTERS = {
  tail: s => { const n = Number(s.short.get('n') ?? 10); return n === 1 ? 'showing only the last line' : `showing only the last ${n} lines` },
  head: s => { const n = Number(s.short.get('n') ?? 10); return n === 1 ? 'showing only the first line' : `showing only the first ${n} lines` },
  grep: s => `keeping lines matching "${clip(s.positional[0] ?? '', 40)}"`,
  sort: () => 'sorted',
  uniq: s => (s.short.has('c') ? 'with repeats counted' : 'without repeats'),
  wc: s => (s.short.has('l') ? 'counting lines' : 'counted'),
  jq: s => 'picked out with jq' + (s.positional[0] ? ` (${clip(s.positional[0], 30)})` : ''),
  cut: () => 'cut to some columns',
  tr: () => 'with characters translated',
  less: () => 'in a pager',
}

/** The first line of a script's docstring or header comment, as a sentence without its period. */
export function scriptSentence(text) {
  const lines = String(text ?? '').split('\n')
  let i = lines[0]?.startsWith('#!') ? 1 : 0
  const rest = lines.slice(i).join('\n')
  const doc = /^\s*(?:#[^\n]*coding[^\n]*\n\s*)?[rubRUB]{0,2}("""|''')([\s\S]*?)\1/.exec(rest)
  const found = doc ? doc[2] : lines.slice(i).find(line => /^\s*(#|\/\/|\/\*\*?|\*)\s*\S/.test(line))?.replace(/^\s*(#+|\/\/+|\/\*\*?|\*)\s*/, '')
  const first = found?.split('\n').map(line => line.trim()).find(Boolean)
  if (!first) return null
  return trimEnd(first.replace(/\s*\([^)]*\)\s*\.?$/, '')) || null
}

/** A make target's own comment: `## target: text`, `target: ... ## text`, or a `# text` line above it. */
export function makeSentence(text, target) {
  const lines = String(text ?? '').split('\n')
  const t = escapeRe(target)
  for (const line of lines) {
    const m = new RegExp('^##\\s*' + t + '\\s*:\\s*(.+)$').exec(line) ?? new RegExp('^' + t + '\\s*:[^#]*##\\s*(.+)$').exec(line)
    if (m) return trimEnd(m[1])
  }
  const at = lines.findIndex(line => new RegExp('^' + t + '\\s*:(?!=)').test(line))
  const above = at > 0 ? /^#+\s*(.+)$/.exec(lines[at - 1]) : null
  return above ? trimEnd(above[1]) : null
}

// ---------- the walk ----------

// Each step with where it runs: { segment, step, dir (absolute or null), shownDir (as typed, once) }.
function walk(command, cwd) {
  let dir = cwd ?? null
  let shown = null
  const out = []
  for (const segment of splitCommand(String(command ?? ''))) {
    const step = parse(segment.text)
    if (step.program === 'cd') {
      const target = step.positional[0]
      dir = target ? resolve(dir, target) : null
      shown = target ? basename(target) : '~'
      out.push({ segment, step, dir, cd: shown })
      continue
    }
    step.heredoc = segment.heredoc
    out.push({ segment, step, dir, shownDir: step.program && !QUIET.has(step.program) ? shown : null })
    if (step.program && !QUIET.has(step.program)) shown = null
  }
  return out
}

/** The scripts and Makefiles whose own descriptions would name the steps, as absolute paths. */
export function filesToRead(command, cwd) {
  const paths = []
  for (const { step, dir } of walk(command, cwd)) {
    if (step.script) paths.push(resolve(dir, step.script))
    if (step.program === 'make') {
      const where = typeof step.short.get('C') === 'string' ? resolve(dir, step.short.get('C')) : dir
      paths.push(where ? normalize(where + '/' + (typeof step.short.get('f') === 'string' ? step.short.get('f') : 'Makefile')) : null)
    }
  }
  return [...new Set(paths.filter(Boolean))]
}

// The sentence for one step, and the clauses that belong to scripts and unknown programs.
function sentence(step, dir, files) {
  if (step.program === 'make') {
    const target = step.positional.find(p => !isAssignment(p))
    const where = typeof step.short.get('C') === 'string' ? resolve(dir, step.short.get('C')) : dir
    const text = where ? files.get(normalize(where + '/' + (typeof step.short.get('f') === 'string' ? step.short.get('f') : 'Makefile'))) : undefined
    step.label = 'make' + (target ? ' ' + target : '')
    return { text: (target && text !== undefined && makeSentence(text, target)) || (target ? 'Run the make target ' + target : 'Run the default make target'), clauses: [] }
  }
  const phrase = PHRASES[step.key] ?? (step.module ? s => `Run the ${s.module} module` : null)
  if (phrase) return { text: phrase(step), clauses: [] }

  const own = step.script ? files.get(resolve(dir, step.script) ?? '') : undefined
  const text = (own !== undefined && scriptSentence(own)) || 'Run ' + step.label
  const modes = []
  const using = []
  for (const [name, value] of step.long) {
    if (name in MODES) modes.push(MODES[name])
    else if (typeof value === 'string') using.push(/[/.]/.test(value) ? 'using ' + fileHint(value) : `with ${name.replace(/-/g, ' ')} ${shortText(value) ?? '…'}`)
    else using.push('with ' + name.replace(/-/g, ' '))
  }
  const on = step.positional.slice(0, 2).map(p => shortText(fileHint(p))).filter(Boolean).map(p => 'on ' + p)
  return { text, clauses: [...modes, ...using, ...on] }
}

/** The steps of a command as sentences, at most MAX_STEPS and a "+N more steps" line. */
export function steps(command, { cwd, files = new Map() } = {}) {
  const built = []
  let lone = null
  for (const item of walk(command, cwd)) {
    const { segment, step, dir } = item
    if (item.cd !== undefined) { lone ??= `cd: Change to folder ${item.cd}.`; continue }
    if (!step.program) continue
    if (QUIET.has(step.program)) continue
    if (segment.joiner === '|' && FILTERS[step.program] && built.length) {
      built.at(-1).after.push(FILTERS[step.program](step))
      continue
    }
    const { text, clauses } = sentence(step, dir, files)
    const env = [...(step.cleanEnv ? ['with a clean environment'] : []), ...(step.sets.length ? ['setting ' + listed(step.sets)] : [])]
    const where = item.shownDir ? ['in ' + item.shownDir] : []
    const piped = segment.joiner === '|' ? ['on the output of the step before'] : []
    built.push({ label: step.label, text: trimEnd(text), clauses: [...clauses, ...env, ...where, ...piped], after: [] })
  }
  const lines = built.map(b => clip(`${b.label}: ${cap(b.text)}${[...b.clauses, ...b.after].map(c => ', ' + c).join('')}.`, MAX_LINE))
  if (!lines.length) return lone ? [lone] : []
  return lines.length > MAX_STEPS ? [...lines.slice(0, MAX_STEPS), `+${lines.length - MAX_STEPS} more steps`] : lines
}

/** The question for the permission dialog: what it does, then its steps; the command only on request. */
// GOAL(steer): each step sentence shows on its own line in the dialog, not squished into one paragraph.
// WATCH(steer): this already joins with '\n', and you saw VS Code run it together. A blank line between lines is the thing to try; the docs say nothing about how a question's newlines are drawn, so check it in a real dialog.
// WATCH(steer): the question must still end in '?' ($.ui.ask asks for that), so keep 'Allow this command?'.
// STEP(steer) 1: add `deletions = []` to the destructured options in the signature below (lines like 'Proposed deletions:', files, warnings).

export function permissionText(input, { full = false, cwd, files, deletions = [] } = {}) {
  const command = String(input?.command ?? '')
  const list = steps(command, { cwd, files })
  const description = typeof input?.description === 'string' ? input.description.trim() : ''
  const lead = description || list[0] || 'a command'
  const body = full
    ? ['Full command:', clip(command, MAX_FULL)]
    : description || list.length > 1 ? list.map((line, n) => (line.startsWith('+') ? '   ' + line : `${n + 1}. ${line}`)) : []
  // STEP(steer) 2: in the return below, spread `...deletions` after `...body`.
  // STEP(steer) 3: replace the '' element with nothing and join with '\n\n', so every line is its own paragraph.
  // WATCH(steer): `body` holds the full command as ONE element, so its own inner newlines are not doubled and may still collapse.
  return ['Run: ' + lead, ...body, ...deletions, 'Allow this command?'].join('\n\n')
}
