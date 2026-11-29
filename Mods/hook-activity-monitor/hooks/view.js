// What the line and the pane say, from the recorded checks.

const WIDTH = 12
const BLOCK = 3

export const clip = (text, limit) => {
  const flat = String(text ?? '').replace(/\s+/g, ' ').trim()
  return flat.length > limit ? flat.slice(0, limit - 1) + '…' : flat
}

// A block that travels right, then left, one cell a frame.
export function bar(frame) {
  const span = WIDTH - BLOCK
  const step = frame % (span * 2)
  const at = step <= span ? step : span * 2 - step
  return '░'.repeat(at) + '█'.repeat(BLOCK) + '░'.repeat(span - at)
}

function line(report, name) {
  const item = report[name]
  if (!item) return name + ' 0: not run'
  const findings = item.findings + (item.findings === 1 ? ' finding' : ' findings')
  return name + ' ' + item.count + ': ' + findings + ' · ' + item.status
}

export const summary = report => line(report, 'Pre') + ' | ' + line(report, 'Finish')

// The one thing a tool call acted on, for the evidence list.
export function target(call) {
  return call.command ?? call.file_path ?? call.notebook_path ?? call.pattern ?? call.url ?? call.query ?? call.skill ?? call.description ?? ''
}

const time = at => {
  const date = new Date(at)
  return [date.getHours(), date.getMinutes(), date.getSeconds()].map(n => String(n).padStart(2, '0')).join(':')
}

export function checkTitle(check) {
  const what = check.category === 'Pre'
    ? 'Before ' + check.tool + ' ' + String(check.target).split('/').pop()
    : 'At Stop'
  const failures = (check.evidence ?? []).filter(item => item.failed).length
  return time(check.at) + ' · ' + what + ' · ' + check.status + (failures ? ' · ' + failures + ' failed call' + (failures === 1 ? '' : 's') : '')
}

export function checkDetail(check) {
  const message = check.message
    ? 'Hook said: ' + check.message
    : check.status === 'OK' ? 'Hook said nothing: no objection.' : 'Hook gave no message.'
  if (check.category === 'Pre') {
    return [
      'File: ' + check.target,
      'Read earlier in this session: ' + (check.wasRead ? 'yes' : 'not seen by the monitor'),
      message,
    ]
  }
  const ran = check.evidence ?? []
  return [
    message,
    'Reply checked: ' + (check.reply || '(none)'),
    ran.length
      ? 'What Claude ran before replying' + (check.dropped ? ' (last ' + ran.length + ' of ' + (ran.length + check.dropped) + ')' : '') + ':'
      : 'Claude ran no tools before this reply: nothing in it was checked this turn.',
    ...ran.flatMap(item => [
      (item.failed ? '✗ ' : '✓ ') + item.tool + (item.agent ? ' (subagent)' : '') + ' ' + item.target,
      ...(item.failed && item.output ? ['    failed: ' + item.output] : []),
    ]),
    'This lists what was run. It does not judge whether the reply is right.',
  ]
}
