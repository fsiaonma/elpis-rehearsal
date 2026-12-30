<script setup lang="ts">
import { usePlatform } from './platform'
const platform = usePlatform()
const tr = platform.text
import { computed, ref, watch, onMounted, onUnmounted, nextTick } from 'vue'
import {
  AtSign,
  ArrowDown,
  ArrowRight,
  UserRoundPlus,
  Users,
  ScrollText,
  MessagesSquare,
  History,
  BriefcaseBusiness,
  GitFork,
  Workflow,
  Radio,
  Lightbulb,
  StepForward,
  Headphones,
  CircleStop,
  Waypoints,
  ArrowUp,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  RefreshCw,
  GitBranch,
  GitCompare,
  RotateCcw,
  Check,
  Plus,
  LockKeyhole,
  CircleHelp,
  Pause,
  Play,
  LoaderCircle,
  X,
  Handshake,
  Rocket,
  BookOpen,
  CornerDownRight,
  PenLine,
} from 'lucide-vue-next'
import { duration, type PublicLine } from '../modules/room/gestures'
import md5 from 'md5'
import Archive from './Archive.vue'
import type { HistoryItem, Point } from '../modules/room/archive'
import Table from './Table.vue'
import Stage from './Stage.vue'
import Portrait from './Portrait.vue'
import Worlds from './Worlds.vue'
import Causal from './Causal.vue'
import './simulation.css'
import type { PublicRoom, Mode, Review, Speech, Insight, Seat } from '../modules/room/core'
type Session = PublicRoom & {
  id: string
  revision: number
  updated: number
  active: number
}
const historyOpen = ref(false)
const archive = ref<{ rooms: HistoryItem[]; unreadable: number }>({
  rooms: [],
  unreadable: 0,
})
const replayPoint = ref<Point>()
const archiveError = ref('')
const demo = !!platform.transport
const localPointer = 'rehearsal:resume'
const tabPointer = demo ? 'elpis-rehearsal:demo:resume' : 'rehearsal'
const samples = [
  {
    title: '谈加薪',
    icon: BriefcaseBusiness,
    text: '我明天要和直属主管、HR谈加薪，希望涨薪 30%。我负责了新项目，团队预算比较紧。',
  },
  {
    title: '客户续约',
    icon: Handshake,
    text: '我和客户谈续约。采购要求降价 30%，我最多接受 10%。技术负责人担心服务缩水。',
  },
  {
    title: '延期上线',
    icon: Rocket,
    text: '我想和两位合伙人讨论延期上线。市场已经邀请了首批用户，研发担心回滚方案没验证。',
  },
]
const room = ref<Session>(),
  mode = ref<Mode>('offline'),
  configured = ref(false),
  modelLabel = ref('模型服务')
const notes = new Map<string, Insight>()
const coaching = ref<Insight>()
const coachingError = ref('')
const thinking = ref(false)
let coachController: AbortController | undefined
const brief = ref(''),
  draft = ref(''),
  branch = ref(0),
  before = ref<number>(),
  oldDraft = ref('')
const pathsOpen = ref(false),
  menu = ref(false),
  sheet = ref(false),
  help = ref(false),
  paused = ref(false),
  busy = ref(false),
  error = ref('')
const review = ref<Review>(),
  against = ref(0),
  pending = ref<Speech>()
const chat = ref<HTMLElement>(),
  composer = ref<HTMLTextAreaElement>(),
  timeline = ref<HTMLElement>()
const current = computed(() => room.value?.branches[branch.value])
const scene = computed(() => room.value?.scene)
const turns = computed(() => current.value?.turns.slice(0, before.value) ?? [])
const ended = computed(() => turns.value.at(-1)?.end)
const world = computed(() => current.value?.world)
const guest = computed(() =>
  world.value?.shifts.some((s) => s.code === 'join' && s.round <= turns.value.length)
    ? world.value.guest
    : undefined,
)
const discoveries = computed(() => world.value?.clues.filter((c) => c.round <= turns.value.length) ?? [])
const changes = computed(() => world.value?.shifts.filter((s) => s.round <= turns.value.length) ?? [])
const decision = computed(() => world.value?.decisions.filter((d) => d.round <= turns.value.length).at(-1))
const ideas = computed(() =>
  scene.value?.type === 'renew'
    ? ['我可以直接降价 10%。', '如果签两年，并将回款提前到季度初，我们可以谈折扣']
    : scene.value?.type === 'salary'
      ? ['我希望加薪 30%，能否谈谈预算和审批限制？', '我想用最近的交付成果，申请晋升评审。']
      : scene.value?.type === 'launch'
        ? ['我建议延期两周。', '能否先邀请 47 家书店试用，再分批开放？']
        : ['你最担心的是什么？', '我建议先试一周，再决定是否继续。'],
)
const name = (id: Speech['by'], path = branch.value) =>
  id === 'me'
    ? '我'
    : id === 'guest'
      ? room.value?.branches[path].world.guest?.name
      : id === 'left' || id === 'right'
        ? scene.value?.[id].name
        : room.value?.branches[path].world.members?.find((m) => m.id === id)?.name
const letter = (n: number) => String.fromCharCode(65 + n)
const kind = {
  offer: '提议',
  ask: '追问',
  dispute: '争议',
  accept: '确认',
  get say() {
    return platform.english?.value ? 'Statement' : '发言'
  },
}
const messages: Record<string, string> = {
  duplicate: '该姓名已占用，请换一个。',
  full: '圆桌已满。',
  config: '尚未配置模型。可切换到离线模式，输入会保留。',
  provider: '暂时无法获得回应，请稍后重试。',
  billing: '模型服务授权或余额异常，请检查服务端配置。输入已保留。',
  limited: '模型请求较多，请稍后重试。输入已保留。',
  format: '回应格式不完整，本轮未提交，请重试。',
  timeout: '等待超时，请重试。',
  denied: '此浏览器无法访问这份排练，请查看历史排练。',
  storage: '本机存档读写失败，请检查磁盘空间及目录权限后重试。',
  conflict: '排练已在其他窗口更新，请刷新后再试。',
  branches: '已达 24 条分支，请继续已有路径。',
  invalid: '请检查输入后重试。',
  ended: '这条路径已结束，可以回到之前某一轮。',
}
let controller: AbortController | undefined
let retry: (() => void) | undefined
const progress = ref('')
const previews = ref<{ by: Seat; text: string }[]>([])
const waitingFor = ref<Seat[]>([])
const nextSpeaker = computed(() => waitingFor.value[previews.value.length])

async function readStream(res: Response, signal?: AbortSignal) {
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader()
  let pending = ''
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) throw Error('provider')
      pending += value
      const lines = pending.split('\n')
      pending = lines.pop()!
      for (const line of lines) {
        const frame = JSON.parse(line)
        if (frame.error) throw Error(frame.error)
        if ('data' in frame) return frame.data
        if (!signal?.aborted && frame.preview && frame.preview.by === nextSpeaker.value) {
          previews.value.push(frame.preview)
          perform(frame.preview)
          if (!reading.value) await scroll()
        }
        if (!signal?.aborted && typeof frame.phase === 'string') progress.value = frame.phase
      }
    }
  } finally {
    reader.releaseLock()
  }
}
async function api<T>(body: object, signal = controller?.signal): Promise<T> {
  const st = Date.now().toString()
  const res = platform.transport
    ? await platform.transport(body, signal)
    : await fetch('/api/rehearsal', {
        method: 'POST',
        body: JSON.stringify(body),
        signal,
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/x-ndjson',
          s_t: st,
          s_sign: md5('klx05hb3n1c9ujp8uhxbs2ikkiowp212_' + st),
        },
      })
  if (res.headers.get('Content-Type')?.includes('application/x-ndjson')) {
    try {
      return await readStream(res, signal)
    } finally {
      if (!signal?.aborted) progress.value = ''
    }
  }
  const data = await res.json()
  if (!res.ok || data.success === false) throw Error(data.error || 'provider')
  return data
}
async function work(fn: () => Promise<void>, again: () => void) {
  if (busy.value) return
  busy.value = true
  progress.value = ''
  error.value = ''
  controller = new AbortController()
  try {
    await fn()
  } catch (e) {
    if (!controller.signal.aborted) {
      error.value = messages[(e as Error).message] || '网络中断，输入已保留。'
      if (previews.value.length) error.value += ' 本轮未保存。'
      retry = again
    }
  } finally {
    if (previews.value.length) stopPlayback()
    waitingFor.value = []
    previews.value = []
    busy.value = false
    controller = undefined
  }
}
const auto = ref(0),
  panel = ref<'map' | 'explore' | ''>(''),
  selectedRound = ref(0),
  batch = ref<number>()
const exploring = ref(false),
  watching = ref(false)
let ticker: ReturnType<typeof setTimeout> | undefined
function halt() {
  auto.value = 0
  clearTimeout(ticker)
}
onUnmounted(halt)
const canRespond = computed(() => {
  const last = turns.value.at(-1)?.events.at(-1)
  return (
    room.value?.mode === 'live' &&
    guest.value &&
    last?.kind === 'ask' &&
    (last.by === 'left' || last.by === 'right') &&
    before.value === undefined &&
    !ended.value
  )
})
function requestReply() {
  if (!canRespond.value || busy.value || !room.value || paused.value) return
  halt()
  const { id, revision } = room.value
  stopPlayback()
  work(async () => {
    room.value = await api<Session>({
      op: 'respond',
      id,
      revision,
      branch: branch.value,
    })
    remember()
    if (!reading.value) await scroll()
    await playResponses()
  }, requestReply)
}
function observe() {
  if (busy.value || !room.value || ended.value || paused.value || before.value !== undefined) return
  const { id, revision } = room.value
  stopPlayback()
  watching.value = true
  work(async () => {
    room.value = await api<Session>({
      op: 'observe',
      id,
      revision,
      branch: branch.value,
    })
    remember()
    if (!reading.value) await scroll()
    await playResponses()
    if (auto.value > 1 && !ended.value) {
      auto.value--
      ticker = setTimeout(observe, 3700)
    } else halt()
  }, observe).finally(() => {
    watching.value = false
    if (error.value) halt()
  })
}
function toggleAuto() {
  if (auto.value) {
    halt()
    if (watching.value) controller?.abort()
    return
  }
  auto.value = 3
  observe()
}
async function coach() {
  const session = room.value
  if (session?.mode !== 'live') return
  const { id, revision } = session
  const key = [id, branch.value, current.value!.turns.length].join('-')
  coaching.value = notes.get(key)
  coachingError.value = ''
  if (coaching.value) return
  const ctl = new AbortController()
  coachController = ctl
  progress.value = ''
  thinking.value = true
  try {
    const answer = await api<Insight>({ op: 'insight', id, revision, branch: branch.value }, ctl.signal)
    if (!ctl.signal.aborted) {
      notes.set(key, answer)
      coaching.value = answer
    }
  } catch (e) {
    if (!ctl.signal.aborted) coachingError.value = messages[(e as Error).message] || '复盘暂不可用'
  } finally {
    if (coachController === ctl) thinking.value = false
  }
}
function stopCoach() {
  coachController?.abort()
  thinking.value = false
  coaching.value = undefined
  coachingError.value = ''
}
onUnmounted(stopCoach)
function openPanel(which: 'map' | 'explore', group?: number) {
  halt()
  batch.value = group
  selectedRound.value =
    which === 'map'
      ? turns.value.length
      : (before.value ?? (ended.value ? turns.value.length - 1 : turns.value.length))
  replayPoint.value = undefined
  panel.value = which
  if (which === 'map') void coach()
  sheet.value = false
  pathsOpen.value = false
  error.value = ''
}
function explore(from: number) {
  if (!room.value || busy.value) return
  const { id, revision, branches } = room.value
  exploring.value = true
  work(
    async () => {
      room.value = await api<Session>({
        op: 'explore',
        branch: branch.value,
        id,
        revision,
        from,
      })
      batch.value = branches.length
      remember()
    },
    () => explore(from),
  ).finally(() => (exploring.value = false))
}
function comparePair(a: number, b: number) {
  choose(b)
  compare(a)
}
function pause() {
  keepReply()
  halt()
  paused.value = true
  controller?.abort()
  sheet.value = false
  pathsOpen.value = false
}
function remember() {
  if (new URLSearchParams(location.search).has('new')) history.replaceState(null, '', location.pathname)
  if (!room.value) return
  const pointer = JSON.stringify([room.value.id, branch.value])
  sessionStorage.setItem(tabPointer, pointer)
  if (!demo) localStorage.setItem(localPointer, pointer)
}
function clearPointer() {
  sessionStorage.removeItem(tabPointer)
  if (!demo) localStorage.removeItem(localPointer)
}
async function openHistory() {
  if (busy.value) return
  halt()
  menu.value = false
  archiveError.value = ''
  busy.value = true
  try {
    archive.value = await api({ op: 'history' })
  } catch (e) {
    archiveError.value = messages[(e as Error).message] || '历史排练暂时无法读取。'
  } finally {
    busy.value = false
    historyOpen.value = true
  }
}
async function resume(id: string, index: number, point?: Point) {
  if (busy.value) return
  busy.value = true
  archiveError.value = ''
  try {
    const next = await api<Session>({ op: 'get', id })
    const saved = point
      ? await api<Review | Insight>({
          op: 'replay',
          id,
          branch: point.branch,
          through: point.through,
          other: point.other,
          otherThrough: point.otherThrough,
        })
      : undefined
    reset()
    room.value = next
    mode.value = next.mode
    branch.value = index
    remember()
    historyOpen.value = false
    await scroll()
    if (!point) stageLast()
    if (point && saved) {
      replayPoint.value = point
      if ('focus' in saved) {
        coaching.value = saved
        selectedRound.value = current.value!.graph.find((n) => n.id === saved.focus)?.round ?? point.through
        panel.value = 'map'
      } else {
        against.value = point.branch
        review.value = saved
      }
    }
  } catch (e) {
    archiveError.value = messages[(e as Error).message] || '读取未完成，请重试。'
  } finally {
    busy.value = false
  }
}
const reading = ref(false)
function readEarlier() {
  reading.value = true
}
const away = ref(false)
function trackScroll() {
  const box = chat.value
  if (box) away.value = box.scrollHeight - box.scrollTop - box.clientHeight > 48
  if (!away.value) reading.value = false
}
async function scroll() {
  await nextTick()
  const box = chat.value
  if (box) box.scrollTop = box.scrollHeight
  away.value = false
  reading.value = false
}
function jumpToLatest() {
  stopPlayback()
  scroll()
}
function followLine() {
  const el = chat.value?.querySelector<HTMLElement>('.line.current')
  const box = chat.value
  if (!box || !el) return
  const rect = el.getBoundingClientRect()
  const top = box.getBoundingClientRect().top
  if (rect.top < top + 10 || rect.bottom > top + box.clientHeight - 10)
    box.scrollTop += rect.top - top - Math.max(10, (box.clientHeight - rect.height) / 2)
}
function restore() {
  work(async () => {
    const info = await api<{ configured: boolean; label?: string }>({
      op: 'init',
    })
    configured.value = info.configured
    modelLabel.value = info.label || '模型服务'
    mode.value = info.configured ? 'live' : 'offline'
    if (new URLSearchParams(location.search).get('new') === '1') return
    const stored = sessionStorage.getItem(tabPointer) ?? (demo ? null : localStorage.getItem(localPointer))
    if (stored) {
      const [id, index] = JSON.parse(stored)
      try {
        room.value = await api<Session>({ op: 'get', id })
        branch.value = room.value.branches[index] ? index : 0
        mode.value = room.value.mode
        remember()
        await scroll()
        stageLast()
      } catch (e) {
        if ((e as Error).message === 'denied') {
          clearPointer()
          return
        }
        throw e
      }
    }
  }, restore)
}
onMounted(restore)
function setMode(value: Mode) {
  mode.value = value
  menu.value = false
  error.value = ''
}
function setDraft(value: string) {
  halt()
  pending.value = undefined
  draft.value = tr(value)
  composer.value?.focus()
}
const creating = ref(false)
const elapsed = ref(0)
function cancelCreation() {
  if (creating.value) controller?.abort()
}
function start(sample?: string) {
  if (busy.value) return
  if (sample) brief.value = tr(sample)
  if (!brief.value.trim()) return
  menu.value = false
  creating.value = true
  elapsed.value = 0
  const started = Date.now()
  const timer = setInterval(() => {
    elapsed.value = Math.floor((Date.now() - started) / 1000)
  }, 1000)
  work(
    async () => {
      room.value = await api<Session>({
        op: 'create',
        mode: mode.value,
        text: brief.value,
      })
      brief.value = ''
      branch.value = 0
      remember()
      await scroll()
      stageLast()
    },
    () => start(),
  ).finally(() => {
    clearInterval(timer)
    creating.value = false
  })
}
function reset() {
  clearTable()
  stopCoach()
  replayPoint.value = undefined
  notes.clear()
  halt()
  panel.value = ''
  clearPointer()
  room.value = undefined
  branch.value = 0
  draft.value = ''
  oldDraft.value = ''
  error.value = ''
  before.value = undefined
  review.value = undefined
  paused.value = false
  sheet.value = false
  pathsOpen.value = false
  pending.value = undefined
}
function choose(n: number) {
  clearTable()
  halt()
  panel.value = ''
  if (busy.value) return
  before.value = undefined
  branch.value = n
  draft.value = ''
  error.value = ''
  pending.value = undefined
  paused.value = false
  review.value = undefined
  sheet.value = false
  pathsOpen.value = false
  remember()
  scroll()
  stageLast()
}
function edit(n: number, alternative?: string) {
  clearTable()
  stopCoach()
  halt()
  panel.value = ''
  if (busy.value) return
  if (before.value === undefined) oldDraft.value = draft.value
  draft.value = alternative
    ? tr(alternative)
    : (current.value!.turns[n].events.find((e) => e.by === 'me')?.text ?? '')
  before.value = n
  paused.value = false
  error.value = ''
  review.value = undefined
  sheet.value = false
  pathsOpen.value = false
  pending.value = undefined
  scroll()
  stageLast()
  nextTick(() => composer.value?.focus())
}
function cancel() {
  clearTable()
  before.value = undefined
  draft.value = oldDraft.value
  error.value = ''
  pending.value = undefined
  scroll()
}
const submitting = ref(false)
const visibleDraft = computed({
  get: () => (submitting.value ? '' : draft.value),
  set: (text: string) => {
    draft.value = text
  },
})
function send() {
  halt()
  panel.value = ''
  const text = draft.value.trim()
  if (!room.value || !text || busy.value || paused.value || ended.value) return
  const { id, revision } = room.value
  const fork = before.value !== undefined
  stopPlayback()
  if (!picked.value.length && /(?:请|让)?(?:大家|各位|每个人|全桌).{0,8}(?:依次|逐一|分别|轮流)/.test(text)) {
    picked.value = seats.value.map((s) => s.id)
  }
  waitingFor.value = [...picked.value]
  submitting.value = true
  perform({ by: 'me', text })
  work(async () => {
    await scroll()
    room.value = await api<Session>({
      op: 'turn',
      id,
      revision,
      branch: branch.value,
      text,
      before: before.value,
      accept: pending.value?.id,
      address: picked.value.length ? [...picked.value] : undefined,
    })
    submitting.value = false
    stopPlayback()
    const count = previews.value.length
    previews.value = []
    waitingFor.value = []
    picked.value = []
    if (fork) branch.value = room.value.branches.length - 1
    before.value = undefined
    draft.value = ''
    oldDraft.value = ''
    pending.value = undefined
    remember()
    if (!reading.value) await scroll()
    await playResponses(count)
  }, send).finally(() => {
    if (submitting.value) stopPlayback()
    submitting.value = false
  })
}
function confirmOffer(offer: Speech) {
  halt()
  picked.value = []
  pending.value = offer
  draft.value = tr('我确认接受「' + offer.text + '」')
  sheet.value = false
  pathsOpen.value = false
}
const canCite = computed(() => {
  const r = review.value
  const s = room.value
  return (
    r &&
    s?.mode === 'live' &&
    r.sides.every(
      (side) =>
        side.last === s.branches[side.branch].turns.length &&
        side.decision &&
        [...side.quotes, ...side.followUp].some((q) => q.by === 'me' && q.round <= side.decision!.round),
    )
  )
})
function compare(other?: number, evidence = false) {
  pathsOpen.value = false
  replayPoint.value = undefined
  halt()
  panel.value = ''
  if (!room.value) return
  const id = room.value.id
  against.value = other ?? current.value?.parent ?? 1
  work(
    async () => {
      review.value = await api<Review>({
        op: 'compare',
        id,
        a: against.value,
        b: branch.value,
        evidence,
      })
    },
    () => compare(other, evidence),
  )
}
function useSuggestion(n: number, text: string) {
  if (current.value && n >= current.value.turns.length) {
    review.value = undefined
    setDraft(text)
    return
  }
  edit(n, text)
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault()
    room.value ? send() : start()
  }
}
function openSheet() {
  halt()
  sheet.value = true
}
function showHelp() {
  halt()
  help.value = true
}
function closeMenus() {
  menu.value = false
  mentions.value = false
}
function closeDialogs() {
  if (mentions.value) {
    mentions.value = false
    return
  }
  if (inviting.value) {
    if (!busy.value) inviting.value = false
    return
  }
  if (historyOpen.value) {
    if (!busy.value) historyOpen.value = false
    return
  }
  replayPoint.value = undefined
  stopCoach()
  if (exploring.value) controller?.abort()
  panel.value = ''
  menu.value = false
  sheet.value = false
  pathsOpen.value = false
  review.value = undefined
  help.value = false
}
const seats = computed(() =>
  scene.value
    ? [
        { ...scene.value.left, id: 'left' as const },
        { ...scene.value.right, id: 'right' as const },
        ...(current.value?.world.members ?? []).filter((m) => m.round <= turns.value.length),
        ...(guest.value ? [{ ...guest.value, id: 'guest' as const }] : []),
      ]
    : [],
)
const inviting = ref(false)
const roleName = ref('')
const roleJob = ref('')
const focus = ref('')
const inviteError = ref('')
const picked = ref<Seat[]>([])
const records = ref(false)
const floorBusy = ref(false)
const acting = ref(false)
const cue = ref(0)
const performing = ref<PublicLine>()
const latest = computed(() => turns.value.at(-1))
const opening = computed<PublicLine>(() => ({ by: 'left', text: scene.value?.opening ?? '', id: 'opening' }))
const onStage = computed<PublicLine | undefined>(() => {
  if (performing.value) return performing.value
  if (previews.value.length) return previews.value.at(-1)
  if (submitting.value) return { by: 'me', text: draft.value }
  if (waitingFor.value.length) return
  return latest.value ? latest.value.events.at(-1) : opening.value
})
const mentions = ref(false)
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
function perform(line: PublicLine, after?: () => void) {
  clearTimeout(timer)
  performing.value = line
  cue.value++
  acting.value = !reduced() && !records.value
  if (acting.value)
    timer = setTimeout(() => {
      acting.value = false
      after?.()
    }, duration(line.text))
}
function replay(line: PublicLine) {
  if (busy.value || paused.value) return
  halt()
  reading.value = false
  records.value = false
  perform(line)
  nextTick(followLine)
}
function keepReply() {
  if (!acting.value) return
  clearTimeout(timer)
  acting.value = false
}
const displaySeats = computed(() =>
  demo ? seats.value.map((p) => ({ ...p, name: tr(p.name), role: tr(p.role) })) : seats.value,
)
const displayLine = computed(() => {
  const line = onStage.value
  return demo && line && line.by !== 'me' ? { ...line, text: tr(line.text) } : line
})
function stageLast() {
  const line = onStage.value
  if (line && line.by !== 'me' && !ended.value) perform(line)
}
function leaveMentions(event: FocusEvent) {
  if (event.relatedTarget instanceof Node && !(event.currentTarget as HTMLElement).contains(event.relatedTarget))
    mentions.value = false
}
function mention(id: Seat) {
  pick(id)
  mentions.value = false
  composer.value?.focus()
}
watch([busy, records, paused], () => {
  mentions.value = false
})
const addressedNames = computed(() => picked.value.map((id) => name(id)).join('、'))
const overCapacity = computed(() => seats.value.filter((s) => s.id.startsWith('p')).length >= 3)
let timer: ReturnType<typeof setTimeout> | undefined
function stopPlayback() {
  clearTimeout(timer)
  acting.value = false
  performing.value = undefined
}
onUnmounted(stopPlayback)
function pick(id: Seat) {
  halt()
  keepReply()
  if (picked.value.includes(id)) picked.value = picked.value.filter((x) => x !== id)
  else picked.value.push(id)
}
async function playResponses(skip = 0) {
  stopPlayback()
  const lines = latest.value?.events.filter((e) => e.by !== 'me').slice(skip) ?? []
  if (records.value || !lines.length || reduced()) return
  const play = (i: number) => {
    perform(lines[i], i + 1 < lines.length ? () => play(i + 1) : undefined)
    if (!reading.value) nextTick(followLine)
  }
  play(0)
}
function showInvite() {
  halt()
  inviteError.value = ''
  roleName.value = ''
  roleJob.value = ''
  focus.value = ''
  inviting.value = true
}
async function invite(decision = false) {
  const s = room.value
  if (!s || busy.value) return
  const role = roleJob.value.trim()
  const person = roleName.value.trim() || role.slice(0, 12)
  if (!decision && !role) return
  const origin = ended.value ? turns.value.length - 1 : before.value
  const fork = origin !== undefined
  const originalText = fork ? current.value?.turns[origin]?.events.find((e) => e.by === 'me')?.text : undefined
  busy.value = true
  inviteError.value = ''
  try {
    const next = await api<Session>({
      op: 'invite',
      id: s.id,
      revision: s.revision,
      branch: branch.value,
      before: origin,
      invite: decision ? 'guest' : { role, name: person, focus: focus.value.trim() || undefined },
    })
    room.value = next
    if (fork) branch.value = next.branches.length - 1
    if (fork && draft.value === originalText) draft.value = ''
    before.value = undefined
    stopPlayback()
    pending.value = undefined
    paused.value = false
    inviting.value = false
    error.value = ''
    records.value = false
    const chosen = decision ? 'guest' : next.branches[branch.value].world.members.at(-1)!.id
    picked.value = [chosen]
    remember()
    await scroll()
  } catch (e) {
    inviteError.value = messages[(e as Error).message] || '暂时无法邀请，请重试。'
  } finally {
    busy.value = false
  }
}
function floor() {
  const s = room.value
  if (!s || busy.value || paused.value || ended.value || pending.value) return
  const address = picked.value.length ? [...picked.value] : seats.value.map((s) => s.id)
  if (draft.value.trim()) {
    picked.value = address
    send()
    return
  }
  halt()
  stopPlayback()
  waitingFor.value = address
  floorBusy.value = true
  work(async () => {
    room.value = await api<Session>({
      op: 'floor',
      id: s.id,
      revision: s.revision,
      branch: branch.value,
      before: before.value,
      address,
    })
    if (before.value !== undefined) branch.value = room.value.branches.length - 1
    before.value = undefined
    stopPlayback()
    const count = previews.value.length
    previews.value = []
    waitingFor.value = []
    picked.value = []
    remember()
    if (!reading.value) await scroll()
    await playResponses(count)
  }, floor).finally(() => (floorBusy.value = false))
}
function clearTable() {
  stopPlayback()
  picked.value = []
  records.value = false
}
async function toggleRecords() {
  records.value = !records.value
  if (records.value) keepReply()
  await nextTick()
  followLine()
  trackScroll()
}

async function openTimeline() {
  halt()
  pathsOpen.value = true
  await nextTick()
  timeline.value?.querySelector('.selected')?.scrollIntoView({ inline: 'center', block: 'nearest' })
}
const modal = computed(
  () =>
    !!(
      inviting.value ||
      historyOpen.value ||
      sheet.value ||
      pathsOpen.value ||
      review.value ||
      panel.value ||
      help.value
    ),
)
let previous: HTMLElement | null = null
watch(modal, async (open) => {
  if (open) mentions.value = false
  if (open && document.activeElement instanceof HTMLElement) previous = document.activeElement
  await nextTick()
  if (open)
    document.querySelector<HTMLElement>('[role=dialog] button:not(:disabled)')?.focus({ preventScroll: true })
  else if (document.activeElement === document.body) previous?.focus({ preventScroll: true })
})
</script>

<template>
  <div class="page" :class="{ inRoom: room }" @click="closeMenus" @keydown.esc="closeDialogs">
    <header class="nav" :inert="modal">
      <component :is="demo ? 'a' : 'div'" :href="demo ? '../' : undefined" class="brand">
        <img :src="demo ? '../icon.svg' : '/dist/prod/icon.svg'" width="32" height="32" alt="" />
        <strong>{{ tr('预演') }}</strong>
      </component>
      <button
        v-if="scene"
        class="sceneTitle"
        :aria-label="tr('议题与条件')"
        :title="tr('议题与条件')"
        :aria-expanded="sheet"
        @click="openSheet"
      >
        <span>{{ tr(scene.title) }}</span><ChevronDown />
      </button>
      <div class="controls">
        <button
          class="plain historyButton"
          :aria-label="tr('历史排练')"
          :title="tr('历史排练')"
          :disabled="busy"
          @click="openHistory"
        >
          <History /><span>{{ tr('历史排练') }}</span>
        </button>
        <button
          v-if="room"
          class="plain newRoom"
          :aria-label="tr('新排练')"
          :title="tr('新排练')"
          :disabled="busy"
          @click="reset"
        >
          <Plus /><span>{{ tr('新排练') }}</span>
        </button>
        <slot name="language" />
      </div>
    </header>

    <main v-if="!room" class="lobby" :inert="modal">
      <section class="welcome">
        <Stage />
        <h1>{{ tr('想先预演哪场对话？') }}</h1>
        <p>
          {{ tr(mode === 'live' ? 'AI 分饰不同角色' : '离线体验使用预设角色')
          }}{{ tr('，你可以先旁听，也可以随时加入。') }}
        </p>
        <div class="inputbox">
          <textarea
            v-model="brief"
            :aria-label="tr('描述对话')"
            maxlength="800"
            rows="3"
            :placeholder="tr('说说你要和谁谈，想争取什么……')"
            @keydown="onKey"
            :disabled="busy"
          ></textarea>
          <div class="between">
            <div class="modes" @click.stop>
              <button
                class="plain"
                :aria-expanded="menu"
                :aria-label="tr(mode === 'live' ? '真实模型' : '离线合成')"
                :disabled="busy"
                @click="menu = !menu"
              >
                <i :class="{ live: mode === 'live' }"></i>{{ tr(mode === 'offline' ? '离线合成' : modelLabel)
                }}<ChevronDown />
              </button>
              <div v-if="menu" class="drop">
                <button v-for="m in ['live', 'offline'] as const" :key="m" @click="setMode(m)">
                  <span
                    >{{ tr(m === 'live' ? '真实模型' : '离线合成')
                    }}<small>{{
                      tr(
                        m === 'offline'
                          ? '仅本地规则，无实时 AI'
                          : demo
                            ? '示例数据，无实时 AI'
                            : configured
                              ? modelLabel
                              : '待配置模型密钥',
                      )
                    }}</small></span
                  ><Check v-if="mode === m" />
                </button>
              </div>
            </div>
            <small v-if="brief.length > 650">{{ brief.length }} / 800</small>
            <button
              class="send"
              :aria-label="tr('进入排练室')"
              :title="tr('进入排练室 · Enter')"
              :disabled="!brief.trim() || busy"
              @click="start()"
            >
              <LoaderCircle class="spin" v-if="busy" /><ArrowUp v-else />
            </button>
          </div>
        </div>
        <div v-if="error" class="error" role="alert">
          {{ tr(error) }}<button @click="retry?.()"><RefreshCw />{{ tr('重试') }}</button>
        </div>
        <div class="samples">
          <template v-if="creating">
            <span role="status"
              >{{ tr('正在准备对话') }}{{ tr(elapsed >= 3 ? ' · ' + elapsed + ' 秒' : '…') }}</span
            >
            <button @click="cancelCreation">{{ tr('取消') }}</button>
          </template>
          <template v-else>
            <button
              v-for="s in samples"
              :key="s.title"
              :title="tr(s.text)"
              @click="start(s.text)"
              :disabled="busy"
            >
              <component :is="s.icon" />{{ tr(s.title) }}
            </button>
          </template>
        </div>
      </section>
      <footer>
        <span>{{
          tr(mode === 'offline' ? '仅本机模拟，无实时 AI' : '对话将发送至所选模型，按量计费，请隐去敏感信息')
        }}</span>
        <button :aria-label="tr('排练帮助')" @click="showHelp"><CircleHelp />{{ tr('怎么用') }}</button>
      </footer>
    </main>

    <main v-else-if="scene && current" class="desk" :class="{ expanded: records }" :inert="modal">
      <div class="between context">
        <button
          v-if="!guest || !overCapacity"
          class="plain invite"
          @click="showInvite"
          :disabled="busy || !!pending"
          :aria-label="tr('添加角色')"
        >
          <UserRoundPlus />{{ tr('加人') }}
        </button>
        <button class="plain logToggle" @click="toggleRecords" :aria-label="tr(records ? '回到圆桌' : '对话记录')">
          <component :is="records ? Users : ScrollText" />{{ tr(records ? '圆桌' : '展开记录') }}
        </button>
        <button class="plain pathButton" :aria-label="tr('路径与轮次')" :disabled="busy" @click="openTimeline">
          <GitBranch />{{ letter(branch) }} · {{ tr(turns.length ? '第 ' + turns.length + ' 轮' : '开场')
          }}<ChevronDown />
        </button>
        <button
          v-if="current.turns.length && !ended && before === undefined"
          class="plain recap"
          :aria-label="tr('因果复盘')"
          :disabled="busy"
          @click="openPanel('map')"
        >
          <Workflow />{{ tr('复盘') }}
        </button>
      </div>
      <div v-if="!records" class="stage" :data-round="turns.length">
        <Table
          :seats="displaySeats"
          :en="platform.english?.value"
          :line="displayLine"
          :cue="cue"
          :talking="acting"
          :disabled="busy || paused || !!ended || !!pending"
          :selected="picked"
          @pick="pick"
          @hold="keepReply"
        />
      </div>
      <div class="conversation">
        <div
          class="transcript"
          :class="{ logbook: records }"
          ref="chat"
          role="log"
          :aria-label="tr('对话记录')"
          aria-live="polite"
          @scroll="trackScroll"
          @wheel="readEarlier"
          @touchmove="readEarlier"
        >
          <div class="line left" :class="{ current: onStage?.id === 'opening' }">
            <Portrait seat="left" />
            <small
              ><button :aria-label="tr('回看开场')" @click="replay(opening)" :disabled="busy || paused">
                {{ tr(scene.left.name) }}<span>{{ tr(scene.left.role) }}</span>
              </button></small
            >
            <p>{{ tr(scene.opening) }}</p>
          </div>
          <section v-for="(turn, n) in turns" :key="n">
            <div class="round">
              <span
                >{{ tr('第') }} {{ n + 1 }} {{ tr('轮')
                }}{{
                  tr(
                    turn.kind === 'join'
                      ? ' · 邀请入席'
                      : turn.kind === 'proxy'
                        ? ' · 策略代演'
                        : turn.kind === 'user'
                          ? ''
                          : ' · 自主协商',
                  )
                }}</span
              >
            </div>
            <template v-for="e in turn.events.filter((e) => e.by === 'me')" :key="e.id">
              <div class="line me" :class="{ current: onStage?.id === e.id }">
                <small
                  ><button :disabled="busy || paused" @click="replay(e)" :aria-label="tr('回看我的发言')">
                    {{ tr('我') }}</button
                  ><button :disabled="busy" @click="edit(n)"><RotateCcw />{{ tr('重说') }}</button></small
                >
                <p>{{ turn.kind === 'proxy' || e.kind === 'accept' ? tr(e.text) : e.text }}</p>
              </div>
            </template>
            <div v-if="turn.kind === 'private'" class="asideTalk">
              <LockKeyhole />
              <div>
                <b>{{ tr(scene.left.name) }} {{ tr('和') }} {{ tr(scene.right.name) }} {{ tr('正在私下磋商') }}</b>
                <p>{{ tr('谈话内容不公开。继续旁听，看看他们愿意带回什么条件。') }}</p>
              </div>
            </div>
            <div v-for="shift in turn.shifts" :key="shift.code" class="dispatch">
              <Radio />
              <div>
                <b>{{ tr(shift.title) }}</b> · {{ tr(shift.text) }}
              </div>
            </div>
            <div
              :data-line="e.id"
              class="line"
              v-for="e in turn.events.filter((e) => e.by !== 'me')"
              :key="e.id"
              :class="[e.by, { current: onStage?.id === e.id }]"
            >
              <Portrait v-if="e.by !== 'me'" :seat="e.by" />
              <small>
                <button
                  @click="replay(e)"
                  :disabled="busy || paused"
                  :aria-label="tr('回看' + name(e.by) + '的发言')"
                  :title="tr('回看第 ' + (n + 1) + ' 轮发言')"
                >
                  {{ tr(name(e.by)) }}<span>{{ tr(kind[e.kind]) }}</span>
                  <i v-if="onStage?.id === e.id" class="signal" :class="{ playing: acting }" aria-hidden="true"
                    ><i></i><i></i><i></i
                  ></i>
                  <Play v-else class="replayIcon" />
                </button>
              </small>
              <p>{{ tr(e.text) }}</p>
              <button
                class="askGuest"
                v-if="canRespond && n === turns.length - 1 && e.id === turn.events.at(-1)?.id && !paused"
                :disabled="busy || !!pending"
                @click="requestReply"
              >
                <CornerDownRight />{{ tr('请' + guest?.name + '回应') }}
              </button>
              <button
                class="discover"
                @click="openSheet"
                :aria-label="tr('查看新线索')"
                v-for="d in turn.discoveries.filter((c) => c.by === e.by)"
                :key="d.by"
              >
                <Lightbulb />{{ tr(d.text) }}
              </button>
            </div>
          </section>
          <div v-if="submitting" class="line me sending">
            <small
              >{{ tr('我') }}<span>{{ tr('发送中') }}</span></small
            >
            <p>{{ draft }}</p>
          </div>
          <div
            v-for="line in previews"
            :key="line.by"
            class="line preview"
            :class="[line.by, { current: onStage?.by === line.by }]"
          >
            <Portrait :seat="line.by" />
            <small
              >{{ tr(name(line.by)) }}<span>{{ tr('本轮尚未保存') }}</span></small
            >
            <p>{{ tr(line.text) }}</p>
          </div>
        </div>
        <button v-if="away" class="jumpLatest" :aria-label="tr('回到最新发言')" @click="jumpToLatest">
          <ArrowDown />{{ tr('最新') }}
        </button>
      </div>
      <div class="compose">
        <div v-if="error" class="error" role="alert">
          {{ tr(error) }}<button @click="retry?.()"><RefreshCw />{{ tr('重试') }}</button>
        </div>
        <div v-if="busy && !error && !modal" class="waiting" role="status">
          <LoaderCircle class="spin" />{{
            tr(
              nextSpeaker
                ? '等待' + name(nextSpeaker) + '回应 · ' + (previews.length + 1) + ' / ' + waitingFor.length
                : progress || (floorBusy ? '等待依次发言…' : '等待回应…'),
            )
          }}
        </div>
        <div v-if="ended" class="notice">
          <span>{{ tr('本场已结束') }}</span>
          <button :disabled="busy" @click="openTimeline"><RotateCcw />{{ tr('换个说法') }}</button>
          <button v-if="room.branches.length > 1" :disabled="busy" @click="compare()">
            <GitCompare />{{ tr('对比复盘') }}
          </button>
          <button class="primary" :disabled="busy" @click="openPanel('map')">
            {{ tr('因果复盘') }}<ArrowUpRight />
          </button>
        </div>
        <div v-else-if="paused" class="notice">
          {{ tr('已暂停，草稿已保留')
          }}<button class="primary" @click="paused = false"><Play />{{ tr('继续') }}</button>
        </div>
        <template v-else>
          <div v-if="before !== undefined && !submitting" class="between changing">
            <span><GitBranch />{{ tr('重说第') }} {{ before + 1 }} {{ tr('轮 · 原路径保留') }}</span
            ><button :disabled="busy" @click="cancel">{{ tr('取消') }}</button>
          </div>
          <div v-if="pending && !submitting" class="between changing">
            {{ tr('发言后将记录你的承诺')
            }}<button :disabled="busy" @click="setDraft('')">{{ tr('取消') }}</button>
          </div>
          <div v-else-if="picked.length" class="between changing addressed">
            <span>{{ tr('请' + addressedNames + '回应') }}</span
            ><button :aria-label="tr('取消点名')" :disabled="busy" @click="picked = []"><X /></button>
          </div>
          <div v-else-if="(!turns.length || before !== undefined) && !busy" class="hints">
            <button v-for="(idea, i) in ideas" :key="idea" @click="setDraft(idea)" :title="tr(idea)">
              <PenLine />{{
                tr(
                  scene.type === 'salary'
                    ? i
                      ? '争取晋升'
                      : '提出涨幅'
                    : scene.type === 'renew'
                      ? i
                        ? '附带条件'
                        : '直接让价'
                      : scene.type === 'launch'
                        ? i
                          ? '分批试用'
                          : '提出延期'
                        : i
                          ? '先试一周'
                          : '询问顾虑',
                )
              }}
            </button>
          </div>
          <div class="editor">
            <div class="writeBar">
              <div class="mentions" @click.stop @focusout="leaveMentions">
                <button
                  class="icon mention"
                  :aria-label="tr('选择回应人')"
                  :title="tr('点名回应')"
                  :aria-expanded="mentions"
                  :disabled="busy || !!pending"
                  @click="mentions = !mentions"
                >
                  <AtSign />
                </button>
                <div v-if="mentions" class="peopleList" role="group" :aria-label="tr('选择回应人')">
                  <button
                    v-for="person in seats"
                    :key="person.id"
                    :aria-pressed="picked.includes(person.id)"
                    @click="mention(person.id)"
                  >
                    <Portrait :seat="person.id" />
                    <span
                      >{{ tr(person.name) }}<small>{{ tr(person.role) }}</small></span
                    >
                    <Check v-if="picked.includes(person.id)" />
                  </button>
                </div>
              </div>
              <textarea
                ref="composer"
                v-model="visibleDraft"
                @input="halt"
                :aria-label="tr('你的发言')"
                maxlength="600"
                rows="1"
                :readonly="!!pending || busy"
                :placeholder="
                  tr(
                    submitting
                      ? ''
                      : before !== undefined
                        ? '换个说法…'
                        : picked.length
                          ? '想问他们什么？'
                          : '说说你的想法…',
                  )
                "
                @keydown="onKey"
              ></textarea>
              <button
                class="send"
                :aria-label="tr(before !== undefined ? '开新分支' : '发言')"
                :title="tr(before !== undefined ? '开新分支' : '发言 · Enter')"
                :disabled="!draft.trim() || busy"
                @click="send"
              >
                <LoaderCircle v-if="busy" class="spin" /><ArrowUp v-else />
              </button>
            </div>
            <div class="tools">
              <div class="controls">
                <button
                  class="plain floor"
                  @click="floor"
                  :disabled="busy || !!pending"
                  :aria-label="tr(picked.length ? '请点名角色发言' : '全桌发言')"
                  :title="tr(draft.trim() ? '发送当前发言，按顺序请他们回应' : '按座位或点名顺序依次发言')"
                >
                  <MessagesSquare />{{
                    tr(
                      draft.trim()
                        ? picked.length
                          ? '发送提问'
                          : '问全桌'
                        : picked.length
                          ? '请发言'
                          : '全桌发言',
                    )
                  }}
                </button>
                <template v-if="before === undefined">
                  <button
                    class="plain"
                    :disabled="(busy && !auto) || !!pending"
                    @click="toggleAuto"
                    :class="{ running: auto }"
                    :aria-label="tr(auto ? '停止旁听' : '自动旁听')"
                    :title="tr('自动旁听，最多三轮')"
                  >
                    <component :is="auto ? CircleStop : Headphones" />{{ tr(auto ? '停止旁听' : '旁听') }}
                  </button>
                  <button
                    v-if="!auto"
                    class="icon single"
                    :aria-label="tr('旁听一轮')"
                    :title="tr('旁听一轮')"
                    @click="observe"
                    :disabled="busy || !!pending"
                  >
                    <StepForward />
                  </button>
                </template>
                <button class="plain" @click="openPanel('explore')" :disabled="busy">
                  <GitFork />{{ tr('平行推演') }}
                </button>
              </div>
              <button class="icon pause" :aria-label="tr('暂停')" :title="tr('暂停')" @click="pause">
                <Pause />
              </button>
            </div>
          </div>
        </template>
        <footer>
          <span>{{ tr(mode === 'live' ? modelLabel : '离线合成') }} {{ tr('· 本机加密保存') }}</span>
          <button :aria-label="tr('排练帮助')" :title="tr('排练帮助')" @click="showHelp">
            <CircleHelp />
          </button>
        </footer>
      </div>
    </main>
    <div class="overlay" v-if="inviting" @click.self="closeDialogs">
      <article class="inviteDialog" role="dialog" aria-modal="true" :aria-label="tr('添加角色')">
        <button class="icon close" :aria-label="tr('关闭邀请')" @click="closeDialogs" :disabled="busy">
          <X />
        </button>
        <h2>{{ tr('邀请谁入席？') }}</h2>
        <p v-if="ended">{{ tr('这场排练已结束。邀请后会从收场前开一条新路径，保留原记录。') }}</p>
        <p v-else-if="before !== undefined">
          {{ tr('邀请后会从第') }} {{ before + 1 }} {{ tr('轮前开一条新路径，原记录保留。') }}
        </p>
        <p v-else>{{ tr('新角色会听到本路径的公开讨论，可以独立提出意见。') }}</p>
        <button class="decisionInvite" v-if="!guest" :disabled="busy" @click="invite(true)">
          <Users />{{ tr('邀请本场决策人') }}<ArrowRight />
        </button>
        <form v-if="!overCapacity" @submit.prevent="invite()">
          <label
            >{{ tr('角色')
            }}<input
              :aria-label="tr('角色')"
              v-model="roleJob"
              required
              maxlength="18"
              :placeholder="tr('例如，财务负责人')"
          /></label>
          <label
            >{{ tr('姓名 · 选填')
            }}<input
              :aria-label="tr('姓名')"
              v-model="roleName"
              maxlength="12"
              :placeholder="tr('默认用角色称呼')"
          /></label>
          <label class="wide"
            >{{ tr('独立立场 · 选填')
            }}<textarea
              :aria-label="tr('独立立场')"
              v-model="focus"
              rows="2"
              maxlength="80"
              :placeholder="tr('例如，关心长期人力成本，希望分阶段调整')"
            ></textarea>
          </label>
          <small class="wide">{{
            tr(
              mode === 'live'
                ? '立场仅发送给该角色的模型，请勿输入敏感信息。'
                : '离线合成只按角色使用预设规则，不分析立场。',
            )
          }}</small>
          <button class="primary wide" type="submit" :disabled="busy || !roleJob.trim()">
            <Plus />{{ tr('加入圆桌') }}
          </button>
        </form>
        <p role="alert" class="error" v-if="inviteError">{{ tr(inviteError) }}</p>
      </article>
    </div>
    <div class="overlay" v-if="sheet && room && scene && current" @click.self="closeDialogs">
      <aside class="shown" role="dialog" aria-modal="true" :aria-label="tr('议题与条件')">
        <div class="between">
          <h2>{{ tr('议题与条件') }}</h2>
          <button class="icon" :aria-label="tr('关闭议题')" @click="closeDialogs">
            <X />
          </button>
        </div>
        <small
          >{{ tr(scene.title) }} {{ tr('· 已模拟') }} {{ tr(turns.filter((t) => t.kind !== 'join').length * 5) }}
          {{ tr('分钟') }}</small
        >
        <div class="roster">
          <div v-for="s in seats" :key="s.id" class="seat">
            <Portrait :seat="s.id" /><b>{{ tr(s.name) }}</b
            >{{ tr(s.role) }}
          </div>
        </div>
        <div class="chips">
          <span v-for="topic in scene.topics" :key="topic">{{ tr(topic) }}</span>
        </div>
        <ul>
          <li v-for="fact in scene.facts" :key="fact">{{ tr(fact) }}</li>
        </ul>
        <hr />
        <div class="decision" v-if="decision">
          <Radio />
          <div>
            <b>{{ tr(decision.label) }}</b><small
              >{{ tr(guest?.name) }} {{ tr('· 第') }} {{ decision.round }} {{ tr('轮 · 仅流程决定') }}</small
            >
          </div>
        </div>
        <div class="notebook">
          <h2>
            <Lightbulb />{{ tr('已知线索') }} <small>{{ discoveries.length }} / 2</small>
          </h2>
          <small v-if="!discoveries.length"
            >{{ tr('各方掌握不同信息。问问')
            }}{{
              tr(
                scene.type === 'salary'
                  ? '评审限制和绩效材料'
                  : scene.type === 'renew'
                    ? '付款期限和服务保障'
                    : scene.type === 'launch'
                      ? '首批用户和回滚预案'
                      : '各方的顾虑和执行条件',
              )
            }}。</small
          >
          <p v-for="d in discoveries" :key="d.by">
            <b>{{ tr(name(d.by)) }} {{ tr('· 第') }} {{ d.round }} {{ tr('轮') }}</b
            >{{ tr(d.text) }}
          </p>
        </div>
        <div v-if="changes.length" class="fieldnotes">
          <h2><Radio />{{ tr('现场变化') }}</h2>
          <p v-for="s in changes" :key="s.code">
            <b>{{ tr('第') }} {{ s.round }} {{ tr('轮 ·') }} {{ tr(s.title) }}</b
            >{{ tr(s.text) }}
          </p>
        </div>
        <h2>{{ tr('提议与承诺') }}</h2>
        <small v-if="before !== undefined">{{ tr('当前只显示重说前的记录') }}</small>
        <p class="empty" v-if="!current.conditions.offers.some((o) => parseInt(o.id) <= turns.length)">
          {{ tr('还没有提议。三方明确接受同一条件后，才会记为共同承诺。') }}
        </p>
        <template v-for="o in current.conditions.offers" :key="o.id">
          <div v-if="parseInt(o.id) <= turns.length" class="offer">
            <small
              >{{ tr('第') }} {{ tr(parseInt(o.id)) }} {{ tr('轮 ·') }} {{ tr(name(o.by)) }}
              {{ tr('提议') }}</small
            >
            <p>{{ tr(o.text) }}</p>
            <b v-if="before === undefined">{{
              tr(
                o.agreed
                  ? '✓ 三方已接受'
                  : o.confirmed.length > 1
                    ? '待确认 · ' + o.confirmed.map((id) => name(id)).join('、') + ' 已表态'
                    : '待确认 · 尚未达成',
              )
            }}</b>
            <button
              v-if="!o.confirmed.includes('me') && before === undefined && !ended"
              :disabled="busy || paused"
              @click="confirmOffer(o)"
            >
              {{ tr('接受这项提议') }}<ChevronRight />
            </button>
          </div>
        </template>
        <hr />
        <h2>{{ tr('待讨论') }}</h2>
        <ul>
          <li v-for="q in scene.open" :key="q">{{ tr(q) }}</li>
        </ul>
        <template v-if="turns.length"
          ><p
            v-for="e in turns.at(-1)?.events.filter((e) => e.by !== 'me' && ['dispute', 'ask'].includes(e.kind))"
            :key="e.id"
            class="follow"
          >
            <b>{{ tr(name(e.by)) }} · {{ tr(kind[e.kind]) }}</b
            >{{ tr(e.text) }}
          </p></template
        >
      </aside>
    </div>
    <div class="overlay" v-if="pathsOpen && current && room" @click.self="closeDialogs">
      <article class="timeline" role="dialog" aria-modal="true" :aria-label="tr('路径与轮次')">
        <button class="icon close" :aria-label="tr('关闭路径')" @click="closeDialogs">
          <X />
        </button>
        <h2>{{ tr('路径') }} {{ letter(branch) }} · {{ current.turns.length }} {{ tr('轮') }}</h2>
        <p>{{ tr('选一轮换个说法，原路径会保留。') }}</p>
        <div class="rail" ref="timeline">
          <span>{{ tr('开场') }}</span>
          <button
            v-for="(t, i) in current.turns"
            :key="i"
            :title="tr(t.events[0]?.text ?? '私下磋商')"
            :disabled="busy"
            :class="{
              selected: before === i || (before === undefined && i === current.turns.length - 1),
            }"
            @click="edit(i)"
          >
            {{ i + 1 }}
          </button>
          <small v-if="!current.turns.length">{{ tr('发言后，时间线会出现在这里') }}</small>
        </div>
        <div v-if="room.branches.length > 1" class="paths">
          <button
            v-for="(b, i) in room.branches"
            :key="i"
            :disabled="busy"
            @click="choose(i)"
            :class="{ chosen: i === branch }"
          >
            <CornerDownRight />{{ letter(i) }} ·
            {{
              tr(
                b.strategy ??
                  (b.parent === null ? '原路径' : '从 ' + letter(b.parent) + ' 第 ' + (b.from + 1) + ' 轮改写'),
              )
            }}
            · {{ b.turns.length }} {{ tr('轮') }}
          </button>
        </div>
        <div class="traceActions">
          <button v-if="ended" @click="openPanel('explore')" :disabled="busy">
            <GitFork />{{ tr('平行推演') }}
          </button>
          <button
            v-if="current.batch !== undefined || room.branches.some((b) => b.batch)"
            @click="openPanel('explore', current.batch ?? room.branches.filter((b) => b.batch).at(-1)?.batch)"
            :disabled="busy"
          >
            <Waypoints />{{ tr('推演图') }}
          </button>

          <button v-if="room.branches.length > 1" class="primary" @click="compare()" :disabled="busy">
            <GitCompare />{{ tr('对比复盘') }}
          </button>
        </div>
      </article>
    </div>
    <Archive
      v-if="historyOpen"
      :items="archive.rooms"
      :unreadable="archive.unreadable"
      :active="room?.id"
      :branch="branch"
      :busy="busy"
      :error="archiveError"
      :has-draft="!!draft.trim()"
      @resume="resume"
      @close="historyOpen = false"
      @retry="openHistory"
    />
    <div class="overlay" v-if="panel && room && current" @click.self="closeDialogs">
      <article
        role="dialog"
        aria-modal="true"
        :class="['simDialog', panel]"
        :aria-label="tr(panel === 'map' ? '因果复盘' : '平行推演')"
      >
        <button class="icon close" :aria-label="tr('关闭')" @click="closeDialogs">
          <X />
        </button>
        <Causal
          v-if="panel === 'map'"
          :path="current"
          :label="letter(branch)"
          :round="selectedRound"
          :through="replayPoint?.through"
          :insight="coaching"
          :thinking="thinking"
          :drafting="progress === '拟写中'"
          :error="coachingError"
          @retry="coach"
          @edit="edit"
        />
        <Worlds
          v-else
          :room="room"
          :branch="branch"
          :initial="selectedRound"
          :batch="batch"
          :progress="progress"
          :busy="busy"
          :error="error"
          @run="explore"
          @compare="comparePair"
          @reset="openPanel('explore')"
          @choose="choose"
          @stop="closeDialogs"
        />
      </article>
    </div>
    <div class="overlay" v-if="review || help" @click.self="closeDialogs">
      <article role="dialog" aria-modal="true" :aria-label="tr(help ? '排练帮助' : '对比复盘')" :class="{ help }">
        <button class="icon close" :aria-label="tr('关闭')" @click="closeDialogs">
          <X />
        </button>
        <template v-if="help">
          <h2><BookOpen />{{ tr('怎么排练？') }}</h2>
          <p>
            {{
              tr(
                '点「加人」邀请决策人或添加最多三名新角色。点座位或输入框左侧的 @ 可多选，顺序就是发言顺序。输入问题后点「问全桌」可请所有人依次回应。直接提问，或点「请发言」让他们接着讨论。',
              )
            }}
          </p>
          <p>
            {{
              tr(
                '「全桌发言」让每人依次回应。新增角色负责提供意见，三方承诺仍由你和两位原谈判方确认。点聊天记录里的名字，圆桌会重演那句发言。点「展开记录」可放大阅读。',
              )
            }}
          </p>
          <p>
            {{
              tr(
                '写下你想和谁谈、想争取什么，或选一个场景直接开始。请使用化名。以「私密：」开头的结尾段落会在生成场景前丢弃。',
              )
            }}
          </p>
          <p>
            {{
              tr(
                '你可以直接发言，也可以点「旁听」让角色先谈三轮。点旁边的单步按钮只听一轮。每轮对话模拟五分钟，邀请入席不计时，角色和结果均为虚构。',
              )
            }}
          </p>
          <p>{{ tr('点顶部的场景名查看角色、线索和提议。谈完可以说「今天就到这里」，再点「复盘」查看转折。') }}</p>
          <p>
            {{
              tr('点路径字母回到任一轮重说，或用「平行推演」试三种策略。原路径会保留，点路径字母即可切换或对比。')
            }}
          </p>
          <p>
            {{
              tr(
                '对话、分支和复盘加密保存在本机，用同一浏览器打开「历史排练」即可恢复。清除本站 Cookie 会失去访问权限。草稿不保存。',
              )
            }}
          </p>
        </template>
        <template v-else-if="review">
          <h2><GitCompare />{{ tr('对比复盘') }}</h2>
          <small v-if="replayPoint" class="savedReview">{{ tr('已存复盘 · 按生成时的进度展示') }}</small>
          <div class="reviewHead">
            {{ tr('第') }} {{ review.round }} {{ tr('轮出现分歧') }}
            <label v-if="!replayPoint && room && room.branches.length > 2"
              >{{ tr('对照') }}
              <select
                :aria-label="tr('选择对照路径')"
                :value="against"
                @change="compare(Number(($event.target as HTMLSelectElement).value))"
              >
                <option v-for="(_, n) in room.branches" :key="n" :value="n" :disabled="n === branch">
                  {{ tr('路径') }} {{ letter(n) }}
                </option>
              </select></label
            >
          </div>
          <p v-if="review.evidence" class="summary">{{ tr('AI 选出的关键发言与决策人原话') }}</p>
          <template v-else-if="canCite">
            <button class="primary" :disabled="busy" @click="compare(against, true)">
              {{ tr(busy ? '正在核对原话…' : 'AI 提取关键句') }}
            </button>
            <p v-if="error" role="alert">{{ tr(error) }}</p>
          </template>
          <p v-else class="summary">
            <b v-if="room?.mode === 'live'">{{ tr('AI 复盘 ·') }} </b>{{ tr(review.summary) }}
          </p>
          <div class="comparison">
            <section v-for="(side, i) in review.sides" :key="side.branch">
              <h3>
                {{ tr('路径') }} {{ letter(side.branch) }}
                <small>{{ tr(side.strategy) }}</small>
              </h3>
              <div v-if="review.evidence" class="quote">
                <small>{{ tr('第') }} {{ tr(review.evidence[i].round) }} {{ tr('轮 · 我的发言') }}</small>
                <p>“{{ tr(review.evidence[i].text) }}”</p>
              </div>
              <div v-if="side.decision && side.decision.round >= review.round" class="quote">
                <small
                  >{{ tr('第') }} {{ tr(side.decision.round) }} {{ tr('轮 ·') }} {{ tr(side.guest?.name) }} ·
                  {{ tr(side.decision.label) }}</small
                >
                <p>“{{ tr(side.decision.text) }}”</p>
              </div>
              <div v-else-if="side.latest" class="quote">
                <small
                  >{{ tr('第') }} {{ tr(side.latest.round) }} {{ tr('轮 ·') }}
                  {{ tr(name(side.latest.by, side.branch)) }}</small
                >
                <p>“{{ tr(side.latest.text) }}”</p>
              </div>
              <details :open="!side.latest && !side.decision">
                <summary>{{ tr('分歧原话与条件') }}</summary>
                <div class="quote" v-for="q in side.quotes" :key="q.id">
                  <small
                    >{{ tr(name(q.by, side.branch)) }} {{ tr('· 第') }} {{ q.round }} {{ tr('轮 ·') }}
                    {{ tr(kind[q.kind]) }}</small
                  >
                  <p>“{{ tr(q.text) }}”</p>
                </div>
                <small v-if="side.action === 'unchanged'">{{ tr('原路径停留在分叉点') }}</small>
                <p v-for="item in side.updates" :key="item.id" class="reviewEvent">
                  {{ tr('第') }} {{ item.round }} {{ tr('轮 ·') }} {{ tr(item.title) }}　{{ tr(item.text) }}
                </p>
                <div class="result">
                  {{ tr('截至第') }} {{ tr(side.last) }} {{ tr('轮 ·') }} {{ tr(side.pending) }}
                  {{ tr('项待确认，') }}{{ tr(side.agreed) }} {{ tr('项共同接受') }}
                  <p v-if="side.terms.length">{{ tr('本轮提及 ·') }} {{ tr(side.terms.join('、')) }}</p>
                  <p
                    v-for="o in side.offers.filter(
                      (o) => parseInt(o.id) !== review?.round || o.confirmed.length > 1,
                    )"
                    :key="o.id"
                  >
                    {{ tr(o.agreed ? '已接受' : '待确认') }} {{ tr('· 第') }} {{ tr(parseInt(o.id)) }}
                    {{ tr('轮「') }}{{ tr(o.text) }}{{ tr('」') }}
                  </p>
                </div>
              </details>
            </section>
          </div>
          <div class="suggestion">
            <b>{{ tr('再试一句') }}</b>
            <p>{{ tr(review.suggestion) }}</p>
            <button class="primary" @click="useSuggestion(review.round - 1, review.suggestion)">
              {{ tr('带回第') }} {{ review.round }} {{ tr('轮') }}<ArrowRight />
            </button>
          </div>
        </template>
      </article>
    </div>
  </div>
</template>
