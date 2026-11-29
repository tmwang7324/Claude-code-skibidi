import { remember, memoryLog, redact } from './memory.js'
import { summary, bar, checkTitle, checkDetail, target, clip } from './view.js'

const EMPTY = { Pre: null, Finish: null, checks: [] }
// Bounds that keep every session's details well inside the store's 4 MiB.
const KEEP_SESSIONS = 10
const KEEP_CHECKS = 15
const KEEP_EVIDENCE = 15
const FRAME_MS = 150
const ORANGE = '#ff8c00'

let report = EMPTY
let memories = []
let queue = Promise.resolve()
let evidence = []
let dropped = 0
let readFiles = new Set()
let open = null
let frame = 0
let timer
let running = null
let trouble = ''

// Redacted before clipping, so a cut cannot leave half a credential readable.
const safe = (text, limit) => clip(redact(String(text ?? '')), limit)

// What the settings hooks (and anything else beneath this mod) answered.
function outcome(result) {
  if (result?.deny || result?.block || result?.preventContinuation) return 'blocked'
  if (result?.ask || result?.additionalContext?.length) return 'attention'
  return 'OK'
}

function said(result) {
  const parts = [result?.deny, result?.block, result?.ask, result?.stopReason, ...(result?.additionalContext ?? [])]
  return safe(parts.filter(part => typeof part === 'string' && part).join('\n'), 600)
}

// One write at a time: parallel tool calls would otherwise overwrite each other.
function record($, category, result, detail) {
  queue = queue.then(async () => {
    const key = 'session:' + await $.session.id()
    const at = await $.clock.now()
    const stored = (await $.store.get(key)) ?? EMPTY
    const checks = stored.checks ?? []
    const status = outcome(result)
    const before = stored[category] ?? { count: 0, findings: 0 }
    const check = { id: (checks[0]?.id ?? 0) + 1, at, category, status, message: said(result), ...detail }
    report = {
      at,
      Pre: stored.Pre,
      Finish: stored.Finish,
      [category]: { count: before.count + 1, findings: before.findings + (status === 'OK' ? 0 : 1), status },
      checks: [check, ...checks].slice(0, KEEP_CHECKS),
    }
    await $.store.set(key, report)
    trouble = ''
    $.ui.invalidate('ui.render')
  }).catch(error => {
    // Shown on the line: a monitor that stops recording should say so.
    trouble = clip(String(error?.message ?? error), 80)
  })
  return queue
}

async function load($) {
  const stored = await $.store.get('session:' + await $.session.id())
  report = stored ? { ...stored, checks: stored.checks ?? [] } : EMPTY
  memories = await memoryLog($)
}

async function prune($) {
  const keys = (await $.store.keys()).filter(key => key.startsWith('session:'))
  const aged = await Promise.all(keys.map(async key => [key, (await $.store.get(key))?.at ?? 0]))
  aged.sort((a, b) => b[1] - a[1])
  for (const [key] of aged.slice(KEEP_SESSIONS)) await $.store.delete(key)
}

async function openPane($) {
  await load($)
  await $.ui.open({ id: 'hook-monitor', title: 'Hook activity', focus: true, closeOnEscape: true })
}

// The bar only moves while a turn runs, alongside Claude's own spinner.
function stopBar() {
  if (timer) timer.cancel()
  timer = undefined
  running = null
}

function startBar($, turnId) {
  stopBar()
  running = turnId
  frame = 0
  timer = $.clock.every(FRAME_MS, () => {
    frame += 1
    $.ui.invalidate('ui.render')
  })
}

export function register(on, options) {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'hook-monitor', description: 'Show each hook check in detail, and saved memories' })
    try {
      await load($)
      await prune($)
    } catch {}
    return next(e)
  })

  on('turn.start', async ($, e, next) => {
    if (!e.agentId && options.spinner !== false) startBar($, e.turnId)
    return next(e)
  })

  on('command.run', { command: 'hook-monitor' }, async ($) => {
    await openPane($)
    const latest = report.checks.slice(0, 5).flatMap(check => [checkTitle(check), ...checkDetail(check).map(text => '    ' + text)])
    return { text: [summary(report), ...latest, ...memories.slice(0, 5).map(memoryLine)].join('\n') }
  })

  // Observers only: every answer from beneath is returned untouched.
  on('tool.call', async ($, e, next) => {
    const result = await next(e)
    if (e.tool !== 'AskUserQuestion') {
      const failed = Boolean(result?.isError || result?.deny)
      evidence.push({
        tool: e.tool,
        target: safe(target(e), 200),
        failed,
        output: failed ? safe(result?.deny ?? result?.text, 300) : '',
        ...(e.agentId ? { agent: true } : {}),
      })
      if (evidence.length > KEEP_EVIDENCE) {
        evidence.shift()
        dropped += 1
      }
      if (e.tool === 'Read' && !failed) readFiles.add(e.file_path)
    }
    return result
  }).catch(($, e, next) => next(e))

  on('classic.PreToolUse', async ($, e, next) => {
    const result = await next(e)
    // Here the tool's name arrives as `tool`, not the `tool_name` a command hook reads.
    const tool = e.tool ?? e.tool_name
    if (tool === 'Edit' || tool === 'Write') {
      const file = e.file_path ?? e.tool_input?.file_path
      await record($, 'Pre', result, { tool, target: safe(file, 200), wasRead: readFiles.has(file) })
    }
    return result
  }).catch(($, e, next) => next(e))

  on('classic.Stop', async ($, e, next) => {
    const result = await next(e)
    await record($, 'Finish', result, { reply: safe(e.last_assistant_message, 400), evidence, dropped })
    evidence = []
    dropped = 0
    return result
  }).catch(($, e, next) => next(e))

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    if (e.agentId) return result
    if (e.reason === 'answer') {
      try {
        await remember($, e, options)
        memories = await memoryLog($)
      } catch {}
    }
    // After the memory step, so the bar never sits frozen while the turn still
    // runs. A turn that started meanwhile keeps its own bar.
    if (running === e.turnId) stopBar()
    $.ui.invalidate('ui.render')
    return result
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    const { Box, Text, Button } = $.ui.resolve(e)
    const row = [
      Button({ key: 'hook-details', label: summary(report) + ' (details)', plain: true, onPress: () => openPane($) }),
      ...(options.spinner !== false && e.props.isWorking ? [Text({ color: ORANGE, children: bar(frame) })] : []),
      ...(trouble ? [Text({ children: 'not recording: ' + trouble })] : []),
    ]
    return Box({ flexDirection: 'column', children: [await next(e), Box({ flexDirection: 'row', gap: 1, children: row })] })
  })

  on('ui.render', { component: 'Pane' }, async ($, e, next) => {
    if (e.requestId !== 'hook-monitor') return next(e)
    const { Box, Text, Button } = $.ui.resolve(e)
    const line = text => Text({ children: text })
    const checks = report.checks.flatMap(check => {
      const shown = open === check.id
      const head = Button({
        key: 'check-' + check.id,
        label: (shown ? '▾ ' : '▸ ') + checkTitle(check),
        plain: true,
        onPress: () => {
          open = shown ? null : check.id
          $.ui.invalidate('ui.render')
        },
      })
      return shown ? [head, ...checkDetail(check).map(text => line('    ' + text))] : [head]
    })
    return Box({
      flexDirection: 'column',
      children: [
        line(summary(report)),
        line('Select a check to see its details.'),
        ...(checks.length ? checks : [line('No checks yet in this session.')]),
        line(' '),
        line('Memory (latest decisions):'),
        ...(memories.length ? memories.map(item => line(memoryLine(item))) : [line('none yet')]),
      ],
    })
  })

  on('tool.check', { tool: 'Bash' }, async ($, e, next) => {
    const decision = await next(e)
    const command = e.input?.command
    if (options.deletionPreview === false || decision.decision !== 'ask' || typeof command !== 'string') return decision
    // preview.py only recognises these leading words, so nothing else depends on it.
    if (!/^\s*(rm|unlink|rmdir|git\s+rm)\b/.test(command)) return decision
    const out = await $.process.run(['/usr/bin/python3', $.plugin.root + '/bin/preview.py'], {
      stdin: JSON.stringify({ command, cwd: await $.session.cwd() }), timeoutMs: 3000,
    })
    if (out.exitCode !== 0) return { decision: 'deny', reason: 'Deletion preview failed. Please inspect the command.' }
    const preview = JSON.parse(out.stdout)
    if (!preview.recognized) return decision
    const text = ['Proposed deletions:', ...preview.files, ...preview.warnings.map(w => 'Warning: ' + w), 'Continue to the normal permission check?'].join('\n')
    let answer
    try { answer = await $.ui.ask(text, ['Continue', 'Cancel']) } catch { answer = 'Cancel' }
    return answer === 'Continue' ? decision : { decision: 'deny', reason: 'Deletion cancelled by user.' }
  }).catch(() => ({ decision: 'deny', reason: 'Deletion review failed.' }))
}

function memoryLine(item) {
  return item.at + ' · ' + item.result + ' · ' + item.detail
}
