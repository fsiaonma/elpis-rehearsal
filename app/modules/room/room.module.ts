import { Controller, Module, Post, Req, Res } from '@nestjs/common'
import { ModuleRef } from '@nestjs/core'
import { LangGraphOrchestratorService } from '@fsiaonma/elpis/nest'
import { randomUUID } from 'node:crypto'
import type { Request, Response } from 'express'
import { Archive } from './archive'
import { command, execute } from './service'
import { check, Fault } from './core'
import { withProgress } from './progress'
import { modelConfig, configured, runner } from './runtime'

const cookie = 'rehearsal_' + (process.env.PORT || 8042)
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
      const runtime = this.modules.get(LangGraphOrchestratorService, { strict: false })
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
      const result = await execute(cmd, {
        archive: this.archive,
        owner,
        signal,
        id: randomUUID,
        configured,
        label: () => modelConfig()?.label || '真实模型',
        runner: (mode, batch) => runner(cmd.op === 'create' ? runtime : graph, mode, signal, batch),
        preview: stream
          ? ({ by, text }) => {
              if (signal.aborted || res.destroyed) return
              if (!res.headersSent) res.type('application/x-ndjson')
              res.write(JSON.stringify({ preview: { by, text } }) + '\n')
            }
          : undefined,
      })
      return finish(result)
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
