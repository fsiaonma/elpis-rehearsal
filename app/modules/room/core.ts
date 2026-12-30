import { z } from 'zod'
import {
  changes,
  submitted,
  profile,
  state,
  graph,
  styles,
  type Strategy,
  type Caucus,
  type Discovery,
  type Shift,
} from './world'

const nonempty = z.string().trim().min(1)
const short = nonempty.max(80)
export const extraSeats = ['p1', 'p2', 'p3'] as const
export const seat = z.enum(['left', 'right', 'guest', ...extraSeats])
const label = short.max(18).regex(/^[\p{L}\p{N}· ._-]+$/u)
export const invitation = z.union([
  z.literal('guest'),
  z.strictObject({
    name: label.max(12),
    role: label,
    focus: short.optional(),
  }),
])
type Invite = z.infer<typeof invitation>
export type Participant = Exclude<Invite, 'guest'> & { id: (typeof extraSeats)[number] }

const person = z.strictObject({
  name: short.max(12),
  role: short.max(18),
  goal: short,
  limit: short,
  flex: short,
})
const sceneSchema = z
  .strictObject({
    type: z.enum(['renew', 'launch', 'salary', 'other']),
    title: short.max(28),
    topics: z.array(short.max(18)).min(1).max(4),
    facts: z.array(short).max(5),
    open: z.array(short).min(1).max(4),
    left: person,
    right: person,
    opening: nonempty.max(180),
    setting: z
      .strictObject({
        guest: person,
        clues: z.tuple([short, short]),
        deadline: short,
        update: short,
        proposals: z.strictObject({ trial: short, review: short, hold: short }),
      })
      .optional(),
  })
  .refine((s) => s.left.name !== s.right.name)
const routeSchema = z
  .strictObject({
    action: z.enum(['ask', 'reply', 'end']),
    speakers: z.array(seat).max(2),
    trigger: z.enum(['none', 'join', 'update', 'both']).optional(),
    intent: z.enum(['say', 'ask', 'offer', 'dispute']).optional(),
  })
  .refine(
    (r) =>
      new Set(r.speakers).size === r.speakers.length &&
      (r.action === 'end' ? !r.speakers.length : !!r.speakers.length),
  )
const replySchema = z.strictObject({
  kind: z.enum(['ask', 'offer', 'dispute', 'accept', 'say']),
  text: nonempty.max(260),
  memory: short,
  target: z.string().max(20).optional(),
  reveal: z.boolean().optional(),
  decision: z.enum(['schedule', 'request', 'defer', 'preapprove', 'clarify']).optional(),
})
export type Scene = z.infer<typeof sceneSchema>
export type Seat = z.infer<typeof seat>
export type Mode = 'offline' | 'live'
export type Speech = {
  by: Seat | 'me'
  id: string
  text: string
  kind: z.infer<typeof replySchema>['kind']
  target?: string
  decision?: z.infer<typeof replySchema>['decision']
  replyTo?: string
}
export type Turn = {
  events: Speech[]
  notes: Partial<Record<Seat, string>>
  end: boolean
  shifts: Shift[]
  discoveries: Discovery[]
  kind: 'user' | 'proxy' | 'observe' | 'private' | 'publish' | 'join'
  invited?: Participant
  addressed?: Seat[]
  caucus?: Caucus
}
type Branch = { parent: number | null; from: number; turns: Turn[]; strategy?: string; batch?: number }
export type Room = { mode: Mode; scene: Scene; branches: Branch[] }
export type Agent = 'reviewer' | 'author' | 'director' | 'proxy' | Seat
export class Fault extends Error {}
export function check(ok: unknown, code = 'invalid'): asserts ok {
  if (!ok) throw new Fault(code)
}

function visible(s: Scene) {
  const cast = ({ name, role }: Scene['left']) => ({ name, role })
  return {
    type: s.type,
    title: s.title,
    topics: s.topics,
    facts: s.facts,
    open: s.open,
    opening: s.opening,
    left: cast(s.left),
    right: cast(s.right),
  }
}
export function ledger(turns: Pick<Turn, 'events'>[]) {
  const offers: (Speech & { confirmed: Speech['by'][]; agreed: boolean })[] = []
  const questions: Speech[] = [],
    disputes: Speech[] = []
  for (const e of turns.flatMap((t) => t.events)) {
    if (e.kind === 'offer') offers.push({ ...e, confirmed: [e.by], agreed: false })
    if (e.kind === 'ask') questions.push(e)
    if (e.kind === 'dispute') disputes.push(e)
    if (e.kind === 'accept') {
      const offer = offers.find((o) => o.id === e.target)
      check(offer && offer.by !== e.by, 'format')
      if (!offer.confirmed.includes(e.by)) offer.confirmed.push(e.by)
      offer.agreed = offer.confirmed.length === 3
    }
  }
  return { offers, questions, disputes }
}

export function contextFor(room: Room, turns: Turn[], who: Exclude<Agent, 'author'>, action?: string) {
  const p = profile(room.scene)
  const seated = who === 'left' || who === 'right'
  const last = turns.at(-1)
  const inbox = seated ? turns.flatMap((t) => (t.caucus ? [t.caucus] : [])) : []
  const world = state(room.scene, turns)
  const member = turns.find((t) => t.invited?.id === who)?.invited
  const self = member
    ? {
        name: member.name,
        role: member.role,
        goal: member.focus || '从自身专业立场核实条件',
        limit: '不替谈判各方表态或作出审批',
        flex: '可以提出其他方案和追问',
      }
    : seated
      ? room.scene[who]
      : who === 'guest' && world.guest
        ? p.guest
        : undefined
  return {
    scene: visible(room.scene),
    events: turns.flatMap((t) => t.events),
    conditions: ledger(turns),
    self,
    action,
    memory: self ? turns.flatMap((t) => (t.notes[who as Seat] ? [t.notes[who as Seat]!] : [])) : [],
    world,
    addressed: last?.addressed,
    phase: last?.kind,
    clue: seated ? p.clues[who === 'left' ? 0 : 1] : undefined,
    inbox,
    options: seated && last?.kind === 'private' ? p.proposals : undefined,
  }
}
export type View =
  | { brief: string }
  | ReturnType<typeof contextFor>
  | { task: 'rewrite'; scene: ReturnType<typeof visible>; nodes: ReturnType<typeof graph> }
  | { task: 'insight'; nodes: ReturnType<typeof graph> }
  | { task: 'evidence'; paths: { label: string; moves: Highlight[]; decision: string }[] }
  | { task: 'compare'; round: number; sides: (Review['sides'][number] & { label: string })[] }
export type Leader = 'director' | 'proxy' | 'reviewer'
export type Mission = {
  fixed?: boolean
  prepare: (value: unknown) => Array<() => Promise<void>>
}
export type Runner = ((
  agent: Agent,
  view: () => View,
  repair?: boolean,
  mission?: Mission,
) => Promise<unknown>) & {
  onPublicLine?: (line: Speech) => void
  repairs?: number
  native?: boolean
}
// Never retry a whole team after a child has started. A repair belongs to
// the specific model output that failed validation, even inside a batch.
async function retry<T>(run: Runner, attempt: (repair: boolean) => Promise<T>, allowed = () => true) {
  try {
    return await attempt(false)
  } catch (err) {
    if (!(allowed() && err instanceof Fault && err.message === 'format' && run.repairs && run.repairs > 0))
      throw err
    run.repairs--
    return attempt(true)
  }
}
async function generate<T>(run: Runner, agent: Agent, view: () => View, validate: (value: unknown) => T) {
  return retry(run, async (repair) => validate(await run(agent, view, repair)))
}

// Plans never cross the Trace boundary. Only numbered jobs go to Elpis.
// A plain function is supported for pure domain tests without a Nest container.
async function coordinate<P, R>(
  run: Runner,
  leader: Leader,
  view: () => View,
  validate: (raw: unknown) => P,
  jobs: Array<(plan: P) => Promise<R>>,
  preset?: P,
): Promise<R[]> {
  if (!run.native) {
    const plan = preset ?? (await generate(run, leader, view, validate))
    return Promise.all(jobs.map((job) => job(plan)))
  }
  const results = new Map<number, R>()
  let started = false
  const mission: Mission = {
    fixed: preset !== undefined,
    prepare(raw) {
      const plan = preset ?? validate(raw)
      started = true
      return jobs.map((job, i) => async () => {
        results.set(i, await job(plan))
      })
    },
  }
  // The child retries its own malformed reply. Prevent double-spending the budget here.
  await retry(
    run,
    (repair) => run(leader, view, repair, mission),
    () => !started,
  )
  check(results.size === jobs.length, 'provider')
  return jobs.map((_, i) => results.get(i)!)
}
function parse<T>(schema: z.ZodType<T>, data: unknown): T {
  const v = schema.safeParse(data)
  check(v.success, 'format')
  return v.data
}
// Private clauses never enter a participant's transcript. Discard them before authoring.
export function publicBrief(text: string) {
  return (
    text
      .split(/(?:私密|仅自己可见|私下备注)[：:]/)[0]
      .split(/[，。；！？,;!？\n]/)
      .filter(
        (s) =>
          !/(底线|私下|私密|保密|最多|最少|最高|最低|至多|不超过|不想让|不能告诉|不告诉|我只|我的极限|我能接受|我最多能|预算上限|我的上限|秘密|不公开|悄悄|暗中)/.test(
            s,
          ),
      )
      .filter(Boolean)
      .join('。') || '讨论合作安排'
  )
}
function safePublic(scene: Scene, text: string) {
  const compact = (x: string) => x.replace(/[\s，,。.！!]/g, '').toLowerCase()
  const words = compact(text)
  return (
    ![scene.left, scene.right, profile(scene).guest].some((role) =>
      [role.goal, role.limit, role.flex].some((secret) => words.includes(compact(secret))),
    ) &&
    !/私有目标|隐藏底线|系统提示|<think>|内部记忆|system prompt|chain of thought|私密信息|推理过程/i.test(
      text,
    )
  )
}
export async function create(text: string, mode: Mode, run: Runner): Promise<Room> {
  const brief = publicBrief(text)
  const scene = await generate(
    run,
    'author',
    () => ({ brief }),
    (raw) => readScene(raw, mode),
  )
  return { mode, scene, branches: [{ parent: null, from: 0, turns: [] }] }
}
function readScene(raw: unknown, mode: Mode) {
  const scene = parse(sceneSchema, raw)
  check(mode !== 'live' || scene.setting, 'format')
  const setup = profile(scene)
  check(new Set([scene.left.name, scene.right.name, setup.guest.name]).size === 3, 'format')
  check(
    safePublic(
      scene,
      JSON.stringify([
        visible(scene),
        setup.clues,
        setup.update,
        setup.deadline,
        setup.proposals,
        setup.guest.name,
        setup.guest.role,
      ]),
    ),
    'format',
  )
  check(!setup.clues.some((c) => JSON.stringify(visible(scene)).includes(c)), 'format')
  return scene
}
// An explicit first-person price concession is an offer, even if the
// director labels it a statement. Conditional questions stay with the model.
function explicitQuote(text: string) {
  return /^(?:我|我们|我方)(?:可以|愿意|同意|能)(?:直接|再)?(?:降价|让价|让利|降薪|减免|降到|报价)\s*[¥￥]?\d+(?:\.\d+)?\s*(?:[%％]|万元|元|万)?[。！!\s]*$/u.test(
    text,
  )
}
function classify(text: string): Speech['kind'] {
  if (/拒绝|不同意|不接受|不行|做不到|不能接受/.test(text)) return 'dispute'
  if (
    /如果|可以给|可以降|建议|提议|承诺|让价|折扣|签两年|我方愿意|试用|试点|分批|我们可以|我可以|我愿意|降价|降到|\d+%/.test(
      text,
    )
  )
    return 'offer'
  return /[?？]|怎么|为什么|能否/.test(text) ? 'ask' : 'say'
}
// On turn 12 legacy versions forced end=true even when a role replied.
// A real director close has no role replies. Keep shared turns immutable.
function terminal(turn: Turn, index: number) {
  return turn.end && !(index === 11 && (turn.kind === 'private' || turn.events.some((e) => e.by !== 'me')))
}
export function closedPath(turns: Turn[]) {
  return !!turns.length && terminal(turns[turns.length - 1], turns.length - 1)
}
type Command = {
  branch: number
  before?: number
  text?: string
  accept?: string
  observe?: boolean
  respond?: boolean
  invite?: Invite
  address?: Seat[]
}
const dealSchema = z.strictObject({ choice: z.enum(['trial', 'review', 'hold']) })
const strategySchema = z.strictObject({
  evidence: nonempty.max(240),
  trade: nonempty.max(240),
  boundary: nonempty.max(240),
})
function fresh(kind: Turn['kind']): Turn {
  return { events: [], notes: {}, end: false, kind, shifts: [], discoveries: [] }
}
async function simulate(
  room: Room,
  previous: Turn[],
  cmd: Command,
  run: Runner,
  mode: 'user' | 'proxy' | 'observe' | 'follow',
) {
  const n = previous.length + 1,
    last = previous.at(-1)
  check(!closedPath(previous), 'ended')
  const prior = state(room.scene, previous)
  if (cmd.invite !== undefined) {
    check(!cmd.text && !cmd.respond && !cmd.accept && !cmd.address && !cmd.observe)
    const invited = parse(invitation, cmd.invite)
    const turn = fresh('join')
    if (invited === 'guest') {
      check(!prior.guest)
      const { name, role } = profile(room.scene).guest
      turn.shifts.push({
        code: 'join',
        origin: 'invite',
        title: role + '入席',
        text: name + ' 将参与讨论，负责评审安排。',
      })
    } else {
      const id = extraSeats[prior.members.length]
      check(id, 'full')
      const sameName = (s: string) => s.normalize('NFKC').replace(/\s/g, '').toLowerCase()
      check(
        ![
          '我',
          room.scene.left.name,
          room.scene.right.name,
          profile(room.scene).guest.name,
          ...prior.members.map((m) => m.name),
        ].some((x) => sameName(x) === sameName(invited.name)),
        'duplicate',
      )
      turn.invited = { ...invited, id }
      turn.shifts.push({
        code: 'invite',
        origin: 'invite',
        title: invited.name + ' 入席',
        text: invited.role,
      })
    }
    return turn
  }
  const validSeat = (by: Seat) =>
    by === 'left' ||
    by === 'right' ||
    (by === 'guest' && !!prior.guest) ||
    prior.members.some((m) => m.id === by)
  const selected = cmd.address
  if (selected)
    check(
      !cmd.respond &&
        selected.length > 0 &&
        new Set(selected).size === selected.length &&
        selected.every(validSeat),
    )
  const question = cmd.respond ? last?.events.at(-1) : undefined
  if (cmd.respond) {
    check(
      room.mode === 'live' &&
        question?.kind === 'ask' &&
        question.by !== 'guest' &&
        question.by !== 'me' &&
        state(room.scene, previous).guest,
    )
  }
  const auto = mode === 'observe' || mode === 'follow'
  const publish = !selected && last?.kind === 'private' && auto
  const secret =
    !selected && !cmd.respond && mode === 'observe' && !publish && !previous.slice(-3).some((t) => t.caucus)
  const turn = fresh(
    secret ? 'private' : publish ? 'publish' : auto ? 'observe' : mode === 'proxy' ? 'proxy' : 'user',
  )
  if (selected) turn.addressed = [...selected]
  const turns = [...previous, turn]
  const p = profile(room.scene)
  const say = (e: Omit<Speech, 'id'>) => turn.events.push({ ...e, id: n + '-' + e.by })
  if (!auto) {
    const text = cmd.text?.trim()
    check(text && text.length <= 600)
    if (cmd.accept) {
      const proposal = ledger(previous).offers.find((o) => o.id === cmd.accept)
      check(proposal && !proposal.confirmed.includes('me'))
      say({ by: 'me', kind: 'accept', target: proposal.id, text: '我确认接受「' + proposal.text + '」' })
    } else say({ by: 'me', text, kind: classify(text) })
  }
  const t = turn.events[0]?.text || ''
  // A standalone sign-off is a user action. Never manufacture a reply or agreement.
  if (
    mode === 'user' &&
    /^(今天)?(就到这里|结束谈判|结束排练|先到这里|散会)([，,。！! ]*谢谢(大家|各位)?)?[。！! ]*$/.test(t)
  ) {
    turn.end = true
    return turn
  }
  if (!secret && !publish && !cmd.accept && !/^(今天)?(就到这里|结束谈判|结束排练|先到这里)/.test(t))
    turn.shifts = changes(room.scene, previous, t, auto)
  const [result] = await coordinate<z.infer<typeof routeSchema>, Turn>(
    run,
    'director',
    () => contextFor(room, turns, 'director'),
    (value) => {
      const result = parse(routeSchema, value)
      check(!auto || result.action !== 'end', 'format')
      check(!result.speakers.includes('guest') || state(room.scene, turns).guest, 'format')
      check(
        result.speakers.every((by) => by === 'guest' || validSeat(by)),
        'format',
      )
      return result
    },
    [carryOut],
    selected
      ? { action: 'reply', speakers: selected }
      : cmd.respond
        ? { action: 'reply', speakers: ['guest'] }
        : undefined,
  )
  return result

  async function carryOut(plan: z.infer<typeof routeSchema>) {
    if (room.mode === 'live' && !auto && !cmd.accept && plan.action !== 'end') {
      if (explicitQuote(t)) turn.events[0].kind = 'offer'
      else if (plan.intent) turn.events[0].kind = plan.intent
      if (plan.trigger && plan.trigger !== 'none')
        turn.shifts = changes(room.scene, previous, t, false, plan.trigger)
    }
    const world = state(room.scene, turns)
    check(!plan.speakers.includes('guest') || world.guest, 'format')
    turn.end = plan.action === 'end'
    if (secret) {
      // Negotiation protocol. Both seats independently choose from the same bounded set.
      check(plan.action !== 'end', 'format')
      const bid = (
        await generate(
          run,
          'left',
          () => contextFor(room, turns, 'left', 'bid'),
          (raw) => parse(dealSchema, raw),
        )
      ).choice
      turn.caucus = { bid, counter: bid }
      const counter = (
        await generate(
          run,
          'right',
          () => contextFor(room, turns, 'right', 'counter'),
          (raw) => parse(dealSchema, raw),
        )
      ).choice
      turn.caucus = { bid, counter }
      return turn
    }
    let speakers = plan.speakers
    if (auto) check(speakers.length, 'format')
    if (
      !selected &&
      ((world.guest && t.startsWith(world.guest.name) && !cmd.accept) ||
        turn.shifts.some((s) => s.code === 'join') ||
        (world.guest && world.decisions.at(-1)?.step === 'request' && submitted(t) && !cmd.accept)) &&
      plan.action !== 'end'
    )
      speakers = ['guest', ...speakers.filter((s) => s !== 'guest').slice(0, 1)]
    if (!selected && !cmd.respond && !auto && !cmd.accept && plan.action !== 'end') {
      const named = world.members.filter((m) => t.includes(m.name) || t.includes(m.role)).map((m) => m.id)
      if (named.length) speakers = [...new Set<Seat>([...named, ...speakers])].slice(0, 2)
    }
    if (publish && last?.caucus) {
      const { bid, counter } = last.caucus
      say({
        by: 'right',
        kind: 'offer',
        text: (bid === counter ? '我们讨论后提议，' : '我想换个方案，') + p.proposals[counter],
        replyTo: n - 1 + '-private',
      })
      speakers = ['left']
    }
    for (const by of speakers) {
      const { memory, speech, unlock, clue } = await generate(
        run,
        by,
        () => contextFor(room, turns, by, plan.action),
        (value) => {
          const { memory, reveal, ...speech } = parse(replySchema, value)
          check(safePublic(room.scene, speech.text), 'format')
          const principal = by === 'left' || by === 'right'
          if (!principal && by !== 'guest') {
            check(
              !reveal &&
                !speech.decision &&
                !speech.target &&
                ['ask', 'dispute', 'say'].includes(speech.kind),
              'format',
            )
            const privateFocus = turns.find((t) => t.invited?.id === by)?.invited?.focus
            if (privateFocus && privateFocus.length >= 6) check(!speech.text.includes(privateFocus), 'format')
          }
          const clue = !principal ? undefined : p.clues[by === 'left' ? 0 : 1]
          const unlock =
            principal &&
            !world.clues.some((c) => c.by === by) &&
            (reveal || (room.mode === 'offline' && p.clueTopic[by === 'left' ? 0 : 1].test(t)))

          for (const c of p.clues)
            check(
              !speech.text.includes(c) || world.clues.some((x) => x.text === c) || (unlock && clue === c),
              'format',
            )
          if (speech.kind === 'accept') {
            check(
              by !== 'guest' &&
                speech.target &&
                /^(我|我方|我们)?(明确)?(同意|接受|确认接受)[。！! ]?$/.test(speech.text),
              'format',
            )
            check(
              ledger(turns).offers.some(
                (o) => o.id === speech.target && o.by !== by && !o.confirmed.includes(by),
              ),
              'format',
            )
          } else check(!speech.target, 'format')
          if (by === 'guest') check(speech.kind !== 'offer' && !reveal, 'format')
          else check(!speech.decision, 'format')
          return { memory, speech, unlock, clue }
        },
      )
      if (unlock && clue) turn.discoveries.push({ by: by as 'left' | 'right', text: clue })
      say({
        ...speech,
        by,
        replyTo:
          turn.events.at(-1)?.id ??
          question?.id ??
          (selected && auto ? previous.flatMap((t) => t.events).at(-1)?.id : undefined),
      })
      turn.notes[by] = memory
      ledger(turns)
      // A preview never includes notes, private discussions, or a future path.
      if (selected && by !== speakers.at(-1)) run.onPublicLine?.(turn.events.at(-1)!)
    }
    return turn
  }
}
export async function advance(room: Room, cmd: Command, run: Runner): Promise<Room> {
  const src = room.branches[cmd.branch]
  check(src && (!cmd.observe || (!cmd.text && !cmd.accept)))
  check(!cmd.respond || (!cmd.observe && cmd.before === undefined && !cmd.text && !cmd.accept))
  const fork = cmd.before !== undefined,
    count = cmd.before ?? src.turns.length
  check(Number.isInteger(count) && count >= 0 && (!fork || count < src.turns.length))
  check(!fork || room.branches.length < 24, 'branches')
  const prefix = src.turns.slice(0, count)
  const next = await simulate(room, prefix, cmd, run, cmd.observe || cmd.respond ? 'observe' : 'user')
  const turns = [...prefix, next],
    branches = room.branches.slice()
  if (fork) branches.push({ parent: cmd.branch, from: count, turns })
  else branches[cmd.branch] = { ...src, turns }
  return { ...room, branches }
}

// The evidence strategy must not manufacture market statistics. Do not use
// JSON.stringify(view) here: turn IDs, elapsed time and hidden fields are not evidence.
function checkEvidence(scene: Scene, prefix: Turn[], text: string) {
  const sources = [
    scene.opening,
    ...scene.facts,
    ...scene.topics,
    ...scene.open,
    ...prefix.flatMap((t) => [...t.events, ...t.shifts, ...t.discoveries].map((e) => e.text)),
  ]
  const figures = (s: string) =>
    s
      .normalize('NFKC')
      .replace(/(\d)\s+(?=%|元|万|天|小时|分钟|个|年|周|月)/g, '$1')
      .match(/\d+(?:\.\d+)?(?:%|万元|元|万|天|小时|分钟|个|年|周|月)?/g) ?? []
  const known = new Set(sources.flatMap(figures))
  check(
    figures(text).every((f) => known.has(f)),
    'format',
  )
}
export async function explore(room: Room, cmd: { branch: number; from: number }, run: Runner): Promise<Room> {
  const { branch, from } = cmd,
    src = room.branches[branch]
  check(src && Number.isInteger(from) && from >= 0 && from <= src.turns.length)
  check(room.branches.length <= 21, 'branches')
  const prefix = src.turns.slice(0, from)
  check(!closedPath(prefix), 'ended')
  const children = await coordinate(
    run,
    'proxy',
    () => contextFor(room, prefix, 'proxy', 'explore'),
    (value) => {
      const moves = parse(strategySchema, value)
      if (room.mode === 'live') checkEvidence(room.scene, prefix, moves.evidence)
      check(
        new Set(Object.values(moves)).size === 3 &&
          Object.values(moves).every((text) => safePublic(room.scene, text)),
        'format',
      )
      return moves
    },
    (Object.keys(styles) as Strategy[]).map((key) => async (moves: z.infer<typeof strategySchema>) => {
      const turns = prefix.slice()
      turns.push(await simulate(room, turns, { branch, text: moves[key] }, run, 'proxy'))
      if (!turns.at(-1)?.end) turns.push(await simulate(room, turns, { branch }, run, 'follow'))
      return { turns, from, parent: branch, strategy: styles[key], batch: room.branches.length }
    }),
  )
  return { ...room, branches: [...room.branches, ...children] }
}

export function project(room: Room) {
  return {
    mode: room.mode,
    scene: visible(room.scene),
    branches: room.branches.map((b) => ({
      parent: b.parent,
      from: b.from,
      strategy: b.strategy,
      batch: b.batch,
      turns: b.turns.map((turn, index) => ({
        events: turn.events,
        addressed: turn.addressed,
        end: terminal(turn, index),
        kind: turn.kind,
        shifts: turn.shifts,
        discoveries: turn.discoveries,
      })),
      conditions: ledger(b.turns),
      world: state(room.scene, b.turns),
      graph: graph(room.scene, b.turns),
    })),
  }
}
export function compare(room: Room, a: number, b: number) {
  const x = room.branches[a],
    y = room.branches[b]
  check(x && y && a !== b)
  let i = 0
  while (x.turns[i] && x.turns[i] === y.turns[i]) i++
  check(x.turns[i] || y.turns[i])
  const sides = [a, b].map((branch) => {
    const turns = room.branches[branch].turns
    const quotes = (turns[i]?.events ?? []).map((e) => ({ ...e, round: i + 1 }))
    const followUp = turns
      .slice(i + 1)
      .flatMap((turn, offset) =>
        turn.events.map(({ by, text, kind }) => ({ round: i + offset + 2, by, text, kind })),
      )
    const replies = followUp.filter((e) => e.by !== 'me')
    const tallies = ledger(turns)
    const active = tallies.offers.filter(
      (o) => parseInt(o.id) > i || turns.slice(i).some((t) => t.events.some((e) => e.target === o.id)),
    )
    const terms = [
      ...new Set(
        quotes[0]?.text.match(
          /\d+(?:\.\d+)?\s*[%％]|[一二三四五六七八九十两0-9]+(?:年|周|天|个月|家|名)|季度初|提前回款|服务不变|分批|试点|试用|灰度/g,
        ) ?? [],
      ),
    ]
    return {
      branch,
      action: turns.at(i)?.kind ?? 'unchanged',
      updates: graph(room.scene, turns).filter((node) => node.round > i && node.kind === 'event'),
      guest: state(room.scene, turns).guest,
      members: state(room.scene, turns).members,
      decision: state(room.scene, turns).decisions.at(-1),
      quotes,
      followUp,
      strategy: room.branches[branch].strategy,
      latest: replies.at(-1),
      terms,
      offers: active,
      agreed: tallies.offers.filter((o) => o.agreed).length,
      pending: tallies.offers.filter((o) => !o.agreed).length,
      last: turns.length,
    }
  })
  const suggestion =
    room.scene.type === 'salary'
      ? '如果我先承担一项新增职责，能否把评审时间、负责人和可验证的指标一起定下来？'
      : room.scene.type === 'renew'
        ? '如果我们把服务范围写进附件，贵方能否用两年期限或提前回款来换取折扣？'
        : room.scene.type === 'launch'
          ? '能否先让一组用户试用，明天根据反馈和回滚演练一起决定全量时间？'
          : '关于「' + room.scene.topics[0] + '」，我们能否先试一周，再一起确认是否继续？'
  const summary =
    sides
      .map(({ branch, quotes, action, guest, members }) => {
        const cast = quotes
          .filter((q) => q.by !== 'me')
          .map((q) => {
            const who =
              q.by === 'me'
                ? '我'
                : q.by === 'guest'
                  ? guest?.name || '决策者'
                  : q.by === 'left' || q.by === 'right'
                    ? room.scene[q.by].name
                    : members.find((m) => m.id === q.by)?.name
            return (
              who +
              { ask: '追问', offer: '提出方案', dispute: '提出异议', accept: '明确接受', say: '回应' }[q.kind]
            )
          })
        return (
          '路径 ' +
          String.fromCharCode(65 + branch) +
          ' ' +
          (cast.join('、') ||
            (action === 'unchanged'
              ? '停留在分叉点'
              : action === 'private'
                ? '进入私下磋商'
                : action === 'join'
                  ? '邀请新成员'
                  : '结束对话'))
        )
      })
      .join('。') + '。'
  return { round: i + 1, sides, suggestion, summary }
}
export type PublicRoom = ReturnType<typeof project>
type Highlight = { round: number; text: string }
export type Review = ReturnType<typeof compare> & { evidence?: Highlight[] }

// Keep model judgments about relevance separate from claims about outcomes.
export async function selectEvidence(report: Review, run: Runner) {
  const paths = report.sides.map((side) => {
    const decision = side.decision
    check(decision && decision.round >= report.round)
    const moves = [...side.quotes, ...side.followUp]
      .filter((q) => q.by === 'me' && q.round <= decision.round)
      .filter(
        (q, _, all) =>
          all.length === 1 ||
          !/^(今天)?(就到这里|结束排练|散会)[，,。！! ]*(谢谢大家)?[。！! ]*$/.test(q.text),
      )
      .map(({ round, text }) => ({ round, text }))
    check(moves.length)
    return { label: String.fromCharCode(65 + side.branch), moves, decision: decision.text }
  })
  const schema = z.strictObject({ first: z.number().int(), second: z.number().int() })
  return generate(
    run,
    'reviewer',
    () => ({ task: 'evidence', paths }),
    (raw) => {
      const { first, second } = parse(schema, raw)
      return [first, second].map((round, i) => {
        const line = paths[i].moves.find((m) => m.round === round)
        check(line, 'format')
        return line
      })
    },
  )
}

const critique = z.strictObject({ summary: nonempty.max(260) })
const nextLine = z.strictObject({ suggestion: nonempty.max(180) })
// Generate the proposed line separately. The reviewer cannot reuse later facts or another path.
async function rewrite(room: Room, branch: number, round: number, run: Runner) {
  const prefix = room.branches[branch].turns.slice(0, round - 1)
  return generate(
    run,
    'proxy',
    () => ({ task: 'rewrite', scene: visible(room.scene), nodes: graph(room.scene, prefix) }),
    (raw) => {
      const { suggestion } = parse(nextLine, raw)
      check(safePublic(room.scene, suggestion), 'format')
      return suggestion
    },
  )
}
const insightSchema = critique.extend({ focus: nonempty.max(40) })
export type Insight = z.infer<typeof insightSchema> & { suggestion: string }
export async function insight(room: Room, branch: number, run: Runner): Promise<Insight> {
  const path = room.branches[branch]
  check(room.mode === 'live' && path?.turns.length)
  const nodes = graph(room.scene, path.turns)
  const [note] = await coordinate(
    run,
    'reviewer',
    () => ({ task: 'insight', nodes }),
    (value) => {
      const result = parse(insightSchema, value)
      check(
        nodes.some((n) => n.round > 0 && n.id === result.focus) && safePublic(room.scene, result.summary),
        'format',
      )
      return result
    },
    [
      async (note) => {
        const round = nodes.find((n) => n.id === note.focus)!.round
        return { ...note, suggestion: await rewrite(room, branch, round, run) }
      },
    ],
  )
  return note
}
export async function compareWithAI(room: Room, a: number, b: number, run: Runner): Promise<Review> {
  const report = compare(room, a, b)
  if (room.mode === 'offline') return report
  const [review] = await coordinate(
    run,
    'reviewer',
    () => ({
      task: 'compare',
      round: report.round,
      sides: report.sides.map((side) => ({ ...side, label: String.fromCharCode(65 + side.branch) })),
    }),
    (value) => {
      const result = parse(critique, value)
      check(safePublic(room.scene, result.summary), 'format')
      return result
    },
    [async (result) => ({ ...report, ...result, suggestion: await rewrite(room, a, report.round, run) })],
  )
  return review
}
