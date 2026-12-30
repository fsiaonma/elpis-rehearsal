// Browser-only ports for the same command service used by the Nest controller.
import { command, execute } from '../../app/modules/room/service'
import { Records, describe } from '../../app/modules/room/records'
import { check, Fault } from '../../app/modules/room/core'
import { offline } from '../../app/modules/room/offline'
import { profile, scripts } from '../../app/modules/room/world'
import { engineInput } from '../dialogue'

const prefix = 'elpis-rehearsal:demo:v1:'
class TabRecords extends Records {
  create(owner, id, room) {
    check(!sessionStorage.getItem(prefix + id), 'conflict')
    return this.write(owner, { id, room, revision: 0, active: 0, updated: Date.now(), reviews: [] })
  }
  write(owner, entry) {
    // Store each shared prefix once, exactly as a graph of branches.
    const branches = entry.room.branches.map((b) => ({ ...b, turns: b.turns.slice(b.from) }))
    try {
      sessionStorage.setItem(prefix + entry.id, JSON.stringify({ ...entry, room: { ...entry.room, branches } }))
    } catch {
      throw new Fault('storage')
    }
    return entry
  }
  read(owner, id) {
    const raw = sessionStorage.getItem(prefix + id)
    check(raw, 'denied')
    const entry = JSON.parse(raw)
    const { branches } = entry.room
    for (const [i, b] of branches.entries()) {
      if (b.parent === null) continue
      check(b.parent < i && branches[b.parent]?.turns.length >= b.from, 'storage')
      b.turns = [...branches[b.parent].turns.slice(0, b.from), ...b.turns]
    }
    return entry
  }
  history(owner) {
    let unreadable = 0
    const rooms = []
    for (const key of Object.keys(sessionStorage)) {
      if (!key.startsWith(prefix)) continue
      try {
        rooms.push(describe(this.read(owner, key.slice(prefix.length))))
      } catch {
        unreadable++
      }
    }
    return { rooms: rooms.sort((a, b) => b.updated - a.updated), unreadable }
  }
}

const archive = new TabRecords()
const label = () => '演示模式'
function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    const cancel = () => {
      clearTimeout(timer)
      reject(signal.reason)
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', cancel)
      resolve()
    }, ms)
    signal.addEventListener('abort', cancel, { once: true })
  })
}

// No model credentials or network fallback. Use the built-in scenario rules
// for the actors, and only observed events for review and citation selection.
function demoRunner(mode, signal) {
  const run = async (agent, view) => {
    const v = view()
    signal.throwIfAborted()
    if ('task' in v) {
      if (v.task === 'rewrite') return { suggestion: scripts(v.scene.type, v.scene.topics[0]).boundary }
      if (v.task === 'evidence')
        return { first: v.paths[0].moves.at(-1).round, second: v.paths[1].moves.at(-1).round }
      if (v.task === 'compare') {
        const summary = v.sides
          .map((s) => s.label + ' · ' + s.pending + ' 项待确认，' + s.agreed + ' 项共同接受')
          .join(' / ')
        return { summary }
      }
      const focus =
        v.nodes.findLast((n) => n.kind === 'result') ??
        v.nodes.findLast((n) => n.kind === 'person') ??
        v.nodes.at(-1)
      const summary =
        focus.kind === 'result'
          ? '查看这项结果之前的发言，核对条件是否已被各方确认。'
          : focus.kind === 'person'
            ? '对照这句回应和上一条记录，试试把下一步的负责人和日期问清楚。'
            : '从这个节点回看现场变化，再选择一句话重试。'
      return { focus: focus.id, summary }
    }
    if (agent === 'author') {
      const brief = v.brief
        .replace(/\b(salary|raise|pay rise|promotion)\b/gi, '加薪')
        .replace(/\b(renewal|renew contract|renew)\b/gi, '续约')
        .replace(/\b(launch|rollout|release)\b/gi, '上线')
      const scene = await offline(agent, () => ({ brief }))
      if (mode === 'offline') return scene
      const { guest, clues, update, deadline, proposals } = profile(scene)
      return { ...scene, setting: { guest, clues, update, deadline, proposals } }
    }
    if (v.addressed?.length > 1 && v.addressed.includes(agent)) {
      await wait(matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 880, signal)
      signal.throwIfAborted()
    }
    const events = v.events.map((e) => (e.by === 'me' ? { ...e, text: engineInput(e.text) } : e))
    const response = await offline(agent, () => ({ ...v, events }))
    if (mode === 'live' && agent === 'director' && v.phase === 'user') {
      const topic = events.findLast((e) => e.by === 'me')?.text ?? ''
      const p = profile(v.scene)
      const update = p.interruption.test(topic),
        join = p.trigger.test(topic)
      if (join || update) response.trigger = join ? (update ? 'both' : 'join') : 'update'
    }
    if (mode === 'live' && ['left', 'right'].includes(agent) && response.text) {
      const p = profile(v.scene)
      const text = events.findLast((e) => e.by === 'me')?.text ?? ''
      if (p.clueTopic[agent === 'left' ? 0 : 1].test(text)) response.reveal = true
    }
    return response
  }
  return run
}

async function request(body, signal, emit) {
  const cmd = command.parse(body)
  if (cmd.op === 'create') cmd.text = cmd.text.split(/\bprivate\s*:/i)[0].trim() || '讨论合作安排'
  if (cmd.op === 'init') return { configured: true, label: label() }
  if (cmd.op === 'turn' && engineInput(cmd.text) === '结束谈判' && cmd.text !== '结束谈判') {
    // An English sign-off must reach the director even if seats were selected.
    cmd.address = undefined
  }
  return execute(cmd, {
    archive,
    owner: 'demo',
    signal,
    id: () => crypto.randomUUID(),
    configured: () => true,
    label,
    runner: (mode) => demoRunner(mode, signal),
    preview: ({ by, text }) => emit({ preview: { by, text } }),
  })
}
export function transport(body, signal = new AbortController().signal) {
  const encoder = new TextEncoder()
  const stream = new ReadableStream({
    async start(controller) {
      const emit = (frame) => controller.enqueue(encoder.encode(JSON.stringify(frame) + '\n'))
      try {
        emit({ data: await request(body, signal, emit) })
      } catch (error) {
        emit({ error: error instanceof Fault ? error.message : 'invalid' })
      } finally {
        controller.close()
      }
    },
  })
  return new Response(stream, { headers: { 'Content-Type': 'application/x-ndjson' } })
}
