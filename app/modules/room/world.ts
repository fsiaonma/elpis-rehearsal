import type { Scene, Turn, Speech } from './core'
export type Deal = 'trial' | 'review' | 'hold'
export type Strategy = 'evidence' | 'trade' | 'boundary'
export const styles: Record<Strategy, string> = {
  evidence: '摆出依据',
  trade: '交换条件',
  boundary: '探问边界',
}
export function submitted(text: string) {
  return (
    !/不能|没能|未能|没有|能否|可否|如果|假如|[?？]|不提交|不准备/.test(text) &&
    /已提交|已附|已发|补齐了|材料齐备|提交了/.test(text)
  )
}
const decisionLabels = {
  schedule: '进入评审排期',
  request: '等待补充材料',
  defer: '暂缓推进',
  preapprove: '初步预批',
  clarify: '说明审批状态',
}
export type Shift = {
  origin: 'clock' | 'speech' | 'invite'
  code: 'deadline' | 'join' | 'update' | 'invite'
  title: string
  text: string
}
export type Discovery = { by: 'left' | 'right'; text: string }
export type Caucus = { bid: Deal; counter: Deal }
type Profile = {
  guest: { name: string; role: string; goal: string; limit: string; flex: string }
  clues: [string, string]
  clueTopic: [RegExp, RegExp]
  trigger: RegExp
  interruption: RegExp
  deadline: string
  update: string
  proposals: Record<Deal, string>
  strategies: Record<Strategy, string>
}
const guest = (name: string, role: string, goal: string) => ({
  name,
  role,
  goal,
  limit: '不在信息不全时作最终批复',
  flex: '允许带条件复核',
})
const pay: Profile = {
  guest: guest('方珂', '部门总监', '让资源优先覆盖关键职责'),
  clues: ['上季度的交付复盘可以用作破格评审材料。', '本月有一次专项评审，周四前必须提交材料。'],
  clueTopic: [/绩效|贡献|成果|职责|业绩|证明|项目/, /预算|调薪|薪资|流程|名额|限制|审批|评审|职级/i],
  trigger: /总监|晋升|破格|外部|offer|离职|跳槽|留任/i,
  interruption: /预算|[0-9]+\s*[%％]|加薪幅度/,
  deadline: '评审日程提前，材料今天 17:00 截止。逾期转入下个周期。',
  update: '财务暂停本月普调。专项申请仍可受理，需要总监签字。',
  proposals: {
    trial: '先代理负责人职责四周，再按交付结果复评。',
    review: '今天把两项可核验的贡献整理成专项申请。',
    hold: '本轮先约定书面反馈日期，暂缓确定涨幅。',
  },
  strategies: {
    evidence: '我想用上季度的交付成果说明职责变化，哪些材料能证明我已承担更高一级的工作？',
    trade: '如果我先负责新项目四周，能否约定验收标准和晋升复评日期？',
    boundary: '如果现在不能调整薪资，预算限制在哪里？还有其他评审渠道吗？',
  },
}
const renew: Profile = {
  guest: guest('顾远', '财务总监', '避免现金流提前透支'),
  clues: ['采购可以把两年总成本作为评标依据。', '故障响应时限会单独列入续约验收。'],
  clueTopic: [/采购|预算|成本|评标|付款|回款|期限|两年/, /技术|服务|响应|故障|支持|保障/],
  trigger: /财务|总监|签批|审批人|决策人/,
  interruption: /竞品|竞争|其他供应商|比价|招标/,
  deadline: '采购把报价截止时间提前到今天下班前，之后只能走补充审批。',
  update: '另一家供应商提交了更低的年费，但服务条款尚未核对。采购要求同口径比价。',
  proposals: {
    trial: '先做一个季度的服务试运行，期满再锁定长约。',
    review: '把基础服务、夜间支持和两年总价分开列明后再评审。',
    hold: '先保留现有服务到月底，再核算价格调整。',
  },
  strategies: {
    evidence: '请按现有服务范围核对两家的总成本，竞品的夜间支持也包含在内吗？',
    trade: '如果签两年，并将回款提前到季度初，我们可以谈折扣。',
    boundary: '在讨论价格前，哪些服务指标必须保留？最终由谁审批？',
  },
}
const launch: Profile = {
  guest: guest('程禾', '产品负责人', '平衡对外承诺与可用性'),
  clues: ['首批用户愿意改成定向体验，但需要提前一天通知。', '研发保留了旧版本镜像，可以先做一次回滚演练。'],
  clueTopic: [/用户|通知|名单|邀请|市场|客户/, /回滚|风险|测试|预案|质量|研发/],
  trigger: /产品负责人|决策人|董事|投资人|全量|拍板/,
  interruption: /故障|宕机|异常|阻断|缺陷/,
  deadline: '渠道方提前锁定发布名单，今天 16:00 后只能调整开放范围。',
  update: '监控发现登录异常，修复验证完成前暂停全量发布。',
  proposals: {
    trial: '仅开放一小批用户试用，次日复核异常率。',
    review: '先做一次回滚演练，再确定开放范围。',
    hold: '暂缓全量上线，今天只发布变更通知。',
  },
  strategies: {
    evidence: '我们先核对测试中出现的异常和回滚记录，再确定上线时间。',
    trade: '我们可以保留原日期，改为小范围试用，再分批开放。',
    boundary: '如果坚持全量上线，谁有权在风险出现时叫停？',
  },
}
function general(topic: string): Profile {
  return {
    guest: guest('林舟', '协调负责人', '核实交付责任和授权范围'),
    clues: ['可以申请一次范围更小的试行。', '书面确认后可以增加一个复核节点。'],
    clueTopic: [/成本|资源|顾虑|试行|安排|谁来|条件/, /时间|确认|限制|风险|流程|复核|期限/],
    trigger: /负责人|决策人|拍板|授权/,
    interruption: /预算|超支|紧急|意外/,
    deadline: '安排发生变化，今天需要先定下一步和责任人。',
    update: '可用资源临时缩减，原计划需要拆成两阶段。',
    proposals: {
      trial: '先试行一周，再共同决定是否扩大范围。',
      review: '请双方各列一项可验证的条件，明天复核。',
      hold: '先不扩大承诺，单独确认下一次沟通时间。',
    },
    strategies: {
      evidence: '关于「' + topic + '」，双方可以先核实哪些事实？',
      trade: '如果先试行一周，能否一起确定复核标准和时间？',
      boundary: '如果资源和预算不够，谁有权决定调整范围？',
    },
  }
}
export function profile(s: Scene): Profile {
  const base =
    s.type === 'salary'
      ? pay
      : s.type === 'renew'
        ? renew
        : s.type === 'launch'
          ? launch
          : general(s.topics[0])
  if (!s.setting) return base
  return {
    ...base,
    clues: s.setting.clues,
    deadline: s.setting.deadline,
    update: s.setting.update,
    guest: s.setting.guest,
    proposals: s.setting.proposals,
  }
}
export function changes(
  scene: Scene,
  prior: Turn[],
  text: string,
  observe: boolean,
  trigger?: 'join' | 'both' | 'update',
) {
  const p = profile(scene),
    n = prior.filter((t) => t.kind !== 'join').length + 1
  const happened = (code: Shift['code']) => prior.some((t) => t.shifts.some((s) => s.code === code))
  const update = trigger === 'update' || trigger === 'both' || p.interruption.test(text)
  const join = trigger === 'join' || trigger === 'both' || p.trigger.test(text)
  const list: Shift[] = []
  if (!happened('update') && (update || n >= 4))
    list.push({
      origin: update ? 'speech' : 'clock',
      code: 'update',
      title: scene.setting
        ? '现场变动'
        : { renew: '竞品报价到达', launch: '登录异常告警', salary: '预算通知', other: '资源调整' }[
            scene.type
          ],
      text: p.update,
    })
  if (!happened('join') && (join || n >= 5 || (observe && n >= 3)))
    list.push({
      origin: join ? 'speech' : 'clock',
      code: 'join',
      title: p.guest.role + '加入',
      text: p.guest.name + '加入讨论，可决定下一步的评审安排。',
    })
  if (!happened('deadline') && n >= 7)
    list.push({ origin: 'clock', code: 'deadline', title: '时间收紧', text: p.deadline })
  return list
}
export function state(scene: Scene, turns: Turn[]) {
  const shifts = turns.flatMap((t, i) => t.shifts.map((s) => ({ ...s, round: i + 1 })))
  const clues = turns.flatMap((t, i) => t.discoveries.map((c) => ({ ...c, round: i + 1 })))
  const decisions = turns.flatMap((t, i) =>
    t.events.flatMap((e) =>
      e.by === 'guest' && e.decision
        ? [{ step: e.decision, label: decisionLabels[e.decision], text: e.text, round: i + 1 }]
        : [],
    ),
  )
  const { name, role } = profile(scene).guest
  return {
    members: turns.flatMap((turn, index) =>
      turn.invited
        ? [{ id: turn.invited.id, name: turn.invited.name, role: turn.invited.role, round: index + 1 }]
        : [],
    ),
    minute: turns.filter((t) => t.kind !== 'join').length * 5,
    shifts,
    clues,
    decisions,
    guest: shifts.some((s) => s.code === 'join') ? { name, role } : undefined,
  }
}

export function scripts(type: Scene['type'], topic: string) {
  return (type === 'salary' ? pay : type === 'renew' ? renew : type === 'launch' ? launch : general(topic))
    .strategies
}

type Node = {
  id: string
  round: number
  title: string
  text: string
  link: string
  kind: 'start' | 'move' | 'event' | 'person' | 'result'
  parent?: string
  speech?: string
  by?: Speech['by']
}
export function graph(scene: Scene, turns: Turn[]) {
  const nodes: Node[] = [
    {
      id: 'start',
      round: 0,
      title: scene.left.name + ' · 开场',
      text: scene.opening,
      link: '',
      kind: 'start',
    },
  ]
  const names: Record<string, string> = {
    left: scene.left.name,
    right: scene.right.name,
    guest: profile(scene).guest.name,
    me: '我',
  }
  const labels = { ask: '追问', dispute: '提出异议', offer: '提议', accept: '接受', say: '回应' }
  const confirmations = new Map<string, Set<string>>()
  for (const [idx, t] of turns.entries()) {
    if (t.invited) names[t.invited.id] = t.invited.name
    const round = idx + 1
    const push = (node: Omit<Node, 'round'>) => nodes.push({ ...node, round })
    let anchor = nodes.at(-1)!.id
    const user = t.events.find((e) => e.by === 'me')
    if (user) {
      push({
        id: user.id,
        title: t.kind === 'proxy' ? '代演发言' : '我的发言',
        text: user.text,
        by: 'me',
        speech: user.id,
        kind: 'move',
        parent: user.target || anchor,
        link: user.target ? '接受此项' : '接着发言',
      })
      anchor = user.id
    } else if (t.kind !== 'join') {
      const id = round + '-clock'
      push({
        id,
        title: '旁听',
        text: '模拟时间推进 5 分钟',
        link: '时间推进',
        parent: anchor,
        kind: 'move',
      })
      anchor = id
    }
    for (const shift of t.shifts) {
      const id = round + '-' + shift.code
      push({
        id,
        title: shift.title,
        text: shift.text,
        kind: 'event',
        parent: anchor,
        link:
          shift.origin === 'invite' ? '邀请入席' : shift.origin === 'speech' ? '触发模拟事件' : '定时事件',
      })
      anchor = id
    }
    if (t.caucus) {
      push({
        id: round + '-private',
        title: '私下磋商',
        text: names.left + '与' + names.right + '私下交换意见，未公开内容。',
        parent: anchor,
        link: '发起磋商',
        kind: 'event',
      })
    }
    let lastSpeaker = anchor
    for (const e of t.events) {
      if (e.by !== 'me') {
        const parent =
          e.target || (t.shifts.length && e.replyTo === user?.id ? anchor : e.replyTo) || lastSpeaker
        push({
          id: e.id,
          title: names[e.by] + ' · ' + labels[e.kind],
          text: e.text,
          by: e.by,
          speech: e.id,
          kind: 'person',
          parent,
          link: e.target ? '接受提案' : t.kind === 'publish' && e === t.events[0] ? '磋商后提出' : '回应',
        })
        lastSpeaker = e.id
        if (e.decision) {
          push({
            id: e.id + '-decision',
            title: decisionLabels[e.decision],
            text: '这项决定只影响后续流程，不代表接受提议。',
            parent: e.id,
            kind: 'result',
            link: '决策进度',
          })
        }
      }
      if (e.kind === 'offer') confirmations.set(e.id, new Set([e.by]))
      if (e.kind === 'accept' && e.target) confirmations.get(e.target)?.add(e.by)
      if (e.kind === 'accept' || e.kind === 'offer') {
        const count = confirmations.get(e.target || e.id)?.size || 1
        push({
          id: e.id + '-state',
          title: count === 3 ? '三方已接受' : '提案仍待确认',
          text:
            count === 3
              ? '此项已获三方明确确认。'
              : count === 2
                ? '已有两方表态，还需第三方确认。'
                : '仅提案方表态，尚未达成。',
          parent: e.id,
          kind: 'result',
          link: '条件变化',
        })
      }
      const clue = t.discoveries.find((c) => c.by === e.by)
      if (clue)
        push({
          id: e.id + '-clue',
          title: '公开新线索',
          text: clue.text,
          parent: e.id,
          link: '进一步披露',
          kind: 'result',
        })
    }
  }
  return nodes
}
