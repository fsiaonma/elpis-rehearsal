import { Controller, Module, Post, Req, Res } from '@nestjs/common'
import { ModuleRef } from '@nestjs/core'
import { LangGraphOrchestratorService } from '@fsiaonma/elpis/nest'
import { randomUUID } from 'node:crypto'
import type { Request, Response } from 'express'
import { z } from 'zod'
import { Archive, stamp, recall, same, type Entry } from './archive'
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
  Fault,
} from './core'
import { withProgress } from './progress'
import { modelConfig, configured, runner } from './runtime'

const index = z.number().int().min(0).max(23)
const round = z.number().int().nonnegative()
const id = z.uuid()
const command = z.discriminatedUnion('op', [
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
const cookie = 'rehearsal_' + (process.env.PORT || 8042)
function snapshot(entry: Entry) {
  return {
    id: entry.id,
    revision: entry.revision,
    updated: entry.updated,
    active: entry.active,
    ...project(entry.room),
  }
}
@Controller('api/rehearsal')
class RoomController {
  private readonly archive = new Archive()
  constructor(private readonly modules: ModuleRef) {}
  @Post()
  async handle(@Req() req: Request, @Res() res: Response) {
    res.set('Cache-Control', 'no-store')
    const closed = new AbortController()
    res.once('close', () => closed.abort())
    const signal = AbortSignal.any([
      closed.signal,
      AbortSignal.timeout(
        req.body?.op === 'explore'
          ? 150000
          : Array.isArray(req.body?.address)
            ? Math.max(120000, Math.min(6, req.body.address.length) * 65000)
            : 120000,
      ),
    ])
    try {
      const origin = req.headers.origin
      check(!origin || origin === 'http://' + req.headers.host, 'denied')
      check(['localhost', '127.0.0.1'].includes(req.hostname), 'denied')
      const parsed = command.safeParse(req.body)
      check(parsed.success)
      const cmd = parsed.data
      let owner =
        req.headers.cookie
          ?.split(/;\s*/)
          .find((c) => c.startsWith(cookie + '='))
          ?.slice(cookie.length + 1) || ''
      if (!this.archive.known(owner)) {
        check(cmd.op === 'init', 'denied')
        owner = randomUUID()
        this.archive.register(owner)
      }
      if (cmd.op === 'init') {
        res.cookie(cookie, owner, {
          httpOnly: true,
          sameSite: 'strict',
          path: '/api/rehearsal',
          maxAge: 400 * 86400000,
        })
        return res.json({ configured: configured(), label: modelConfig()?.label })
      }
      if (cmd.op === 'history') return res.json(this.archive.history(owner))
      const runtime = this.modules.get(LangGraphOrchestratorService, { strict: false })
      if (cmd.op === 'create') {
        check(cmd.mode === 'offline' || configured(), 'config')
        const room = await create(cmd.text, cmd.mode, runner(runtime, cmd.mode, signal))
        signal.throwIfAborted()
        return res.json(snapshot(this.archive.create(owner, randomUUID(), room)))
      }
      const entry = this.archive.read(owner, cmd.id)
      if (cmd.op === 'get') return res.json(snapshot(entry))
      if (cmd.op === 'replay') return res.json(recall(entry, cmd))
      if ('revision' in cmd) check(entry.revision === cmd.revision, 'conflict')
      const stream = req.headers.accept === 'application/x-ndjson'
      const graph = stream
        ? withProgress(runtime, (phase) => {
            if (signal.aborted || res.destroyed) return
            if (!res.headersSent) res.type('application/x-ndjson')
            res.write(JSON.stringify({ phase }) + '\n')
          })
        : runtime
      const finish = (data: unknown) =>
        res.headersSent ? res.end(JSON.stringify({ data }) + '\n') : res.json(data)
      const run = runner(graph, entry.room.mode, signal, cmd.op === 'explore' ? 3 : 1)
      if (
        stream &&
        entry.room.mode === 'live' &&
        (cmd.op === 'floor' || (cmd.op === 'turn' && cmd.address))
      ) {
        run.onPublicLine = ({ by, text }) => {
          if (signal.aborted || res.destroyed) return
          if (!res.headersSent) res.type('application/x-ndjson')
          res.write(JSON.stringify({ preview: { by, text } }) + '\n')
        }
      }
      if (cmd.op === 'insight' || cmd.op === 'compare') {
        const point = cmd.op === 'insight' ? stamp(entry.room, cmd.branch) : stamp(entry.room, cmd.a, cmd.b)
        if (entry.reviews.some((review) => same(review, point))) {
          const saved = recall(entry, point)
          if (cmd.op === 'compare' && cmd.evidence && 'sides' in saved && !saved.evidence) {
            check(entry.room.mode === 'live')
            const evidence = await selectEvidence(saved, run)
            signal.throwIfAborted()
            return finish(this.archive.annotate(owner, cmd.id, entry.revision, point, evidence))
          }
          return finish(saved)
        }
        const result =
          cmd.op === 'insight'
            ? await insight(entry.room, cmd.branch, run)
            : await compareWithAI(entry.room, cmd.a, cmd.b, run)
        signal.throwIfAborted()
        const label = entry.room.mode === 'offline' ? '离线合成' : modelConfig()?.label || '真实模型'
        return finish(this.archive.remember(owner, cmd.id, entry.revision, point, result, label))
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
      return finish(snapshot(this.archive.commit(owner, cmd.id, cmd.revision, room, active)))
    } catch (e) {
      if (res.destroyed) return
      const code = signal.aborted ? 'timeout' : e instanceof Fault ? e.message : 'provider'
      closed.abort()
      if (res.headersSent) return res.end(JSON.stringify({ error: code }) + '\n')
      return res
        .status(code === 'storage' ? 503 : code === 'denied' ? 403 : code === 'conflict' ? 409 : 400)
        .json({ error: code })
    }
  }
}
@Module({ controllers: [RoomController] })
export class RoomModule {}
