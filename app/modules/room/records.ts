import { check, closedPath, compare, type Room, type Insight, type Review } from './core'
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
    a.branch === b.branch && a.through === b.through && a.other === b.other && a.otherThrough === b.otherThrough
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
      preview: (b.turns.at(-1)?.events.at(-1)?.text ?? (b.turns.length ? '私下磋商' : e.room.scene.opening)).slice(
        0,
        72,
      ),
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

// Storage implementations preserve shared turn identities across branches.
export abstract class Records {
  abstract read(owner: string, id: string): Entry
  protected abstract write(owner: string, entry: Entry): Entry
  abstract create(owner: string, id: string, room: Room, active?: number, revision?: number): Entry
  abstract history(owner: string): { rooms: HistoryItem[]; unreadable: number }
  // Re-read after every asynchronous inference. Updates are synchronous from this
  // point through write, so a concurrent analysis cannot clobber another turn.
  commit(owner: string, id: string, revision: number, room: Room, active: number) {
    const current = this.read(owner, id)
    check(current.revision === revision, 'conflict')
    check(room.branches[active])
    return this.write(owner, { ...current, room, revision: revision + 1, active, updated: Date.now() })
  }
  annotate(owner: string, id: string, revision: number, point: Point, evidence: NonNullable<Review['evidence']>) {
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
}
