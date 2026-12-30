import { z } from 'zod'
import { stamp, recall, same, type Entry, type Records } from './records'
import {
  create,
  seat,
  invitation,
  advance,
  explore,
  compareWithAI,
  selectEvidence,
  insight,
  project,
  check,
  type Runner,
  type Mode,
} from './core'

const index = z.number().int().min(0).max(23)
const round = z.number().int().nonnegative()
const id = z.uuid()
export const command = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('init') }),
  z.strictObject({ op: z.literal('history') }),
  z.strictObject({
    op: z.literal('replay'),
    id,
    branch: index,
    through: round,
    other: index.optional(),
    otherThrough: round.optional(),
  }),
  z.strictObject({
    op: z.literal('create'),
    text: z.string().trim().min(1).max(800),
    mode: z.enum(['offline', 'live']),
  }),
  z.strictObject({ op: z.literal('get'), id }),
  z.strictObject({
    op: z.literal('explore'),
    id,
    revision: z.number().int().nonnegative(),
    branch: index,
    from: round,
  }),
  z.strictObject({
    op: z.literal('invite'),
    id,
    revision: round,
    branch: index,
    before: round.optional(),
    invite: invitation,
  }),
  z.strictObject({
    op: z.literal('floor'),
    before: round.optional(),
    id,
    revision: round,
    branch: index,
    address: z.array(seat).min(1).max(6),
  }),
  z.strictObject({ op: z.literal('respond'), id, revision: z.number().int().nonnegative(), branch: index }),
  z.strictObject({ op: z.literal('observe'), id, revision: z.number().int().nonnegative(), branch: index }),
  z.strictObject({ op: z.literal('insight'), id, branch: index, revision: z.number().int().nonnegative() }),
  z.strictObject({ op: z.literal('compare'), id, a: index, b: index, evidence: z.boolean().optional() }),
  z.strictObject({
    op: z.literal('turn'),
    id,
    revision: z.number().int().nonnegative(),
    branch: index,
    before: round.optional(),
    address: z.array(seat).min(1).max(6).optional(),
    accept: z.string().max(20).optional(),
    text: z.string().trim().min(1).max(600),
  }),
])
function snapshot(entry: Entry) {
  return {
    id: entry.id,
    revision: entry.revision,
    updated: entry.updated,
    active: entry.active,
    ...project(entry.room),
  }
}

export async function execute(
  cmd: Exclude<z.infer<typeof command>, { op: 'init' }>,
  ctx: {
    archive: Records
    owner: string
    signal: AbortSignal
    id: () => string
    configured: () => boolean
    label: () => string
    runner: (mode: Mode, batch: number) => Runner
    preview?: (line: { by: string; text: string }) => void
  },
) {
  const { archive, owner, signal } = ctx
  if (cmd.op === 'history') return archive.history(owner)
  if (cmd.op === 'create') {
    check(cmd.mode === 'offline' || ctx.configured(), 'config')
    const room = await create(cmd.text, cmd.mode, ctx.runner(cmd.mode, 1))
    signal.throwIfAborted()
    return snapshot(archive.create(owner, ctx.id(), room))
  }
  const entry = archive.read(owner, cmd.id)
  if (cmd.op === 'get') return snapshot(entry)
  if (cmd.op === 'replay') return recall(entry, cmd)
  if ('revision' in cmd) check(entry.revision === cmd.revision, 'conflict')

  const run = ctx.runner(entry.room.mode, cmd.op === 'explore' ? 3 : 1)
  if (ctx.preview && entry.room.mode === 'live' && (cmd.op === 'floor' || (cmd.op === 'turn' && cmd.address)))
    run.onPublicLine = ctx.preview
  if (cmd.op === 'insight' || cmd.op === 'compare') {
    const point = cmd.op === 'insight' ? stamp(entry.room, cmd.branch) : stamp(entry.room, cmd.a, cmd.b)
    if (entry.reviews.some((review) => same(review, point))) {
      const saved = recall(entry, point)
      if (cmd.op === 'compare' && cmd.evidence && 'sides' in saved && !saved.evidence) {
        check(entry.room.mode === 'live')
        const evidence = await selectEvidence(saved, run)
        signal.throwIfAborted()
        return archive.annotate(owner, cmd.id, entry.revision, point, evidence)
      }
      return saved
    }
    const result =
      cmd.op === 'insight'
        ? await insight(entry.room, cmd.branch, run)
        : await compareWithAI(entry.room, cmd.a, cmd.b, run)
    signal.throwIfAborted()
    const label = entry.room.mode === 'offline' ? '离线合成' : ctx.label()
    return archive.remember(owner, cmd.id, entry.revision, point, result, label)
  }
  const room =
    cmd.op === 'explore'
      ? await explore(entry.room, cmd, run)
      : await advance(
          entry.room,
          cmd.op === 'turn' || cmd.op === 'invite'
            ? cmd
            : {
                branch: cmd.branch,
                observe: cmd.op === 'observe' || cmd.op === 'floor',
                before: cmd.op === 'floor' ? cmd.before : undefined,
                address: cmd.op === 'floor' ? cmd.address : undefined,
                respond: cmd.op === 'respond',
              },
          run,
        )
  signal.throwIfAborted()
  const active =
    (cmd.op === 'turn' || cmd.op === 'floor' || cmd.op === 'invite') && cmd.before !== undefined
      ? room.branches.length - 1
      : cmd.branch
  return snapshot(archive.commit(owner, cmd.id, cmd.revision, room, active))
}
