import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes, randomUUID } from 'node:crypto'
import {
  closeSync,
  existsSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { serialize, deserialize } from 'node:v8'
import { check, closedPath, compare, Fault, type Room, type Insight, type Review } from './core'
import { graph } from './world'

export type Point = { branch: number; through: number; other?: number; otherThrough?: number }
export type Saved = Point & {
  evidence?: Review['evidence']
  date: number
  model: string
  summary: string
  suggestion: string
  focus?: string
}
export type Entry = {
  id: string
  revision: number
  active: number
  updated: number
  room: Room
  reviews: Saved[]
}
export function stamp(room: Room, branch: number, other?: number): Point {
  const turns = room.branches[branch]?.turns
  check(turns && (other === undefined ? turns.length : other !== branch && room.branches[other]))
  const through = turns.length
  return other === undefined
    ? { branch, through }
    : { branch, through, other, otherThrough: room.branches[other].turns.length }
}
export function same(a: Point, b: Point) {
  return (
    a.branch === b.branch &&
    a.through === b.through &&
    a.other === b.other &&
    a.otherThrough === b.otherThrough
  )
}
export function recall(entry: Entry, point: Point): Insight | Review {
  const saved = entry.reviews.find((r) => same(r, point))
  check(saved)
  const { summary, suggestion, focus, branch, through, other, otherThrough } = saved
  if (other === undefined) {
    check(focus, 'storage')
    return { summary, suggestion, focus }
  }
  const branches = entry.room.branches.slice()
  for (const [n, count] of [
    [branch, through],
    [other, otherThrough!],
  ]) {
    branches[n] = { ...branches[n], turns: branches[n].turns.slice(0, count) }
  }
  const report = compare({ ...entry.room, branches }, branch, other)
  if (saved.evidence) return { ...report, evidence: saved.evidence, summary: '', suggestion }
  return { ...report, summary, suggestion }
}
export function describe(e: Entry) {
  return {
    id: e.id,
    title: e.room.scene.title,
    mode: e.room.mode,
    updated: e.updated,
    active: e.active,
    branches: e.room.branches.map((b) => ({
      count: b.turns.length,
      ended: closedPath(b.turns),
      parent: b.parent,
      from: b.from,
      strategy: b.strategy,
      preview: (
        b.turns.at(-1)?.events.at(-1)?.text ?? (b.turns.length ? '私下磋商' : e.room.scene.opening)
      ).slice(0, 72),
    })),
    reviews: e.reviews.map(({ date, model, branch, through, other, otherThrough }) => ({
      date,
      model,
      branch,
      through,
      other,
      otherThrough,
    })),
  }
}
export type HistoryItem = ReturnType<typeof describe>
function io<T>(action: () => T): T {
  try {
    return action()
  } catch (err) {
    if (err instanceof Fault) throw err
    throw new Fault('storage')
  }
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const magic = Buffer.from('ERP1')
// No browser bearer or encryption key is written to this directory. Each room
// has a distinct key derived from the installation's random HttpOnly cookie.
function key(owner: string, id: string) {
  return Buffer.from(hkdfSync('sha256', owner, id, 'elpis-rehearsal/room/v1', 32))
}
export class Archive {
  constructor(
    private root = join(process.env.REHEARSAL_TEST ? '.test' : 'data', 'archive', process.env.PORT || '8042'),
  ) {}
  private dir(owner: string) {
    check(uuid.test(owner), 'denied')
    return join(this.root, createHash('sha256').update(owner).digest('hex'))
  }
  known(owner: string) {
    return uuid.test(owner) && existsSync(this.dir(owner))
  }
  register(owner: string) {
    io(() => mkdirSync(this.dir(owner), { recursive: true, mode: 0o700 }))
  }
  private filename(owner: string, id: string) {
    check(uuid.test(id), 'denied')
    return join(this.dir(owner), id + '.room')
  }
  read(owner: string, id: string): Entry {
    const file = this.filename(owner, id)
    check(existsSync(file), 'denied')
    return io(() => {
      const data = readFileSync(file)
      check(data.length > 32 && data.subarray(0, 4).equals(magic), 'storage')
      const decipher = createDecipheriv('aes-256-gcm', key(owner, id), data.subarray(4, 16))
      decipher.setAuthTag(data.subarray(16, 32))
      const plain = Buffer.concat([decipher.update(data.subarray(32)), decipher.final()])
      // V8 structured clone preserves shared turn references used by compare().
      const value = deserialize(plain) as Entry
      check(value.id === id && value.room?.branches[value.active] && Array.isArray(value.reviews), 'storage')
      return value
    })
  }
  private write(owner: string, e: Entry) {
    const target = this.filename(owner, e.id)
    io(() => {
      const iv = randomBytes(12)
      const cipher = createCipheriv('aes-256-gcm', key(owner, e.id), iv)
      const encrypted = Buffer.concat([cipher.update(serialize(e)), cipher.final()])
      const bytes = Buffer.concat([magic, iv, cipher.getAuthTag(), encrypted])
      const temp = target + '.' + randomUUID() + '.tmp'
      const fd = openSync(temp, 'wx', 0o600)
      try {
        try {
          writeFileSync(fd, bytes)
          fsyncSync(fd)
        } finally {
          closeSync(fd)
        }
        renameSync(temp, target)
      } catch (error) {
        try {
          unlinkSync(temp)
        } catch {}
        throw error
      }
    })
    return e
  }
  create(owner: string, id: string, room: Room, active = 0, revision = 0) {
    check(!existsSync(this.filename(owner, id)), 'conflict')
    check(room.branches[active])
    return this.write(owner, { id, room, revision, active, updated: Date.now(), reviews: [] })
  }
  // Re-read after every asynchronous inference. Updates are synchronous from this
  // point through rename, so a concurrent analysis cannot clobber another turn.
  commit(owner: string, id: string, revision: number, room: Room, active: number) {
    const current = this.read(owner, id)
    check(current.revision === revision, 'conflict')
    check(room.branches[active])
    return this.write(owner, { ...current, room, revision: revision + 1, active, updated: Date.now() })
  }
  annotate(
    owner: string,
    id: string,
    revision: number,
    point: Point,
    evidence: NonNullable<Review['evidence']>,
  ) {
    const entry = this.read(owner, id)
    check(entry.revision === revision, 'conflict')
    const saved = entry.reviews.find((item) => same(item, point))
    check(saved && saved.other !== undefined)
    if (!saved.evidence) {
      saved.evidence = evidence
      this.write(owner, entry)
    }
    return recall(entry, point)
  }
  remember(
    owner: string,
    id: string,
    revision: number,
    point: Point,
    result: Insight | Pick<Review, 'summary' | 'suggestion'>,
    model: string,
  ) {
    const entry = this.read(owner, id)
    check(entry.revision === revision, 'conflict')
    check(same(stamp(entry.room, point.branch, point.other), point))
    if (!entry.reviews.some((r) => same(r, point))) {
      const focus = 'focus' in result ? result.focus : undefined
      if (point.other === undefined)
        check(
          graph(entry.room.scene, entry.room.branches[point.branch].turns).some(
            (n) => n.round > 0 && n.id === focus,
          ),
          'format',
        )
      entry.updated = Date.now()
      entry.reviews.unshift({
        ...point,
        model,
        date: entry.updated,
        focus,
        summary: result.summary,
        suggestion: result.suggestion,
      })
      this.write(owner, entry)
    }
    return recall(entry, point)
  }
  history(owner: string) {
    const rooms: HistoryItem[] = []
    let unreadable = 0
    for (const name of io(() => readdirSync(this.dir(owner)))) {
      if (!name.endsWith('.room')) continue
      try {
        rooms.push(describe(this.read(owner, name.slice(0, -5))))
      } catch {
        unreadable++
      }
    }
    rooms.sort((a, b) => b.updated - a.updated)
    return { rooms, unreadable }
  }
}
