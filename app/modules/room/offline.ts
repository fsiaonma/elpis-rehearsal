import type { Runner, View, Agent } from './core'
import { submitted, scripts } from './world'
function person(name: string, role: string, goal: string, limit: string, flex: string) {
  return { name, role, goal, limit, flex }
}
function write(brief: string) {
  if (/加薪|调薪|晋升|升职|涨薪|薪资|工资/.test(brief))
    return {
      type: 'salary',
      title: '年度调薪谈判',
      topics: ['薪酬调整', '职责范围', '评审时间'],
      facts: ['主管和人事共同参与本次讨论'],
      open: ['哪些贡献可以核验？', '何时能拿到书面答复？'],
      left: person(
        '许然',
        '直属主管',
        '保住团队骨干和内部公平',
        '无法承诺未获批的薪资',
        '可以为关键项目负责人提名',
      ),
      right: person('江南', '人事伙伴', '按统一职级口径评估', '不能绕过职级审批', '可以整理跨部门评议'),
      opening: '你想聊薪资调整。先说说看，最近哪件事最能说明你的职责已经变了？',
    }
  if (/续约|采购|降价|折扣/.test(brief)) {
    const ask = brief.match(/(?:采购|客户|对方)[^。]*?(\d+)\s*[%％]/)?.[1]
    const price = ask ? '采购希望降价 ' + ask + '%' : '采购希望重新讨论价格'
    return {
      type: 'renew',
      title: '客户续约谈判',
      topics: ['续约价格', '服务范围', '付款节奏'],
      facts: [price, '技术方关注服务保障'],
      open: ['价格和期限如何交换？', '服务标准是否维持？'],
      left: person(
        '林岚',
        '采购经理',
        '在年度预算内完成采购',
        '不能自行批准跨年付款',
        '可为长期协议争取审批',
      ),
      right: person('周屿', '技术负责人', '维持业务连续性', '故障升级通道不可取消', '可分层安排常规支持'),
      opening:
        (ask ? '这次续约，我们希望价格能降 ' + ask + '%。' : '这次续约，我们需要把费用再压一压。') +
        '你们能给出什么方案？',
    }
  }
  if (/延期|合伙|上线|发版/.test(brief))
    return {
      type: 'launch',
      title: '上线时间协商',
      topics: ['上线日期', '交付范围', '回滚预案'],
      facts: ['团队正在讨论是否调整上线时间'],
      open: ['哪些用户先体验？', '谁来决定是否回滚？'],
      left: person('叶宁', '市场合伙人', '保住首批种子用户', '不能对外无限期跳票', '可以缩小首发名单'),
      right: person('陈默', '研发合伙人', '避免新版本故障', '无应急值班不能全量', '愿意先开放小流量'),
      opening: '首批用户已经在等了。如果推迟上线，今天怎么跟他们解释？',
    }
  const job = /加薪|薪资|升职|调薪/.test(brief),
    rent = /房租|租房|房东/.test(brief)
  const subject = job ? '薪资调整' : rent ? '租期与租金' : brief.slice(0, 14)
  return {
    type: 'other',
    title: subject,
    topics: [subject, '执行安排', '责任分配'],
    facts: [brief.slice(0, 68)],
    open: ['先解决什么？', '谁能承诺下一步？'],
    left: person(
      '许然',
      job ? '直属主管' : rent ? '房东' : '协商代表',
      '争取可执行的约定',
      '无法独自承担成本',
      '可拆成两期',
    ),
    right: person(
      '江南',
      job ? '人事伙伴' : rent ? '合租人' : '协调人',
      '明确责任归属',
      '不同意口头无限承诺',
      '可接受试行',
    ),
    opening: '关于「' + subject + '」，我想先听听你最希望今天定下哪一件事？',
  }
}
function respond(agent: Exclude<Agent, 'author'>, v: Extract<View, { events: unknown }>) {
  const { scene: s, events, memory } = v
  const me = events.filter((e) => e.by === 'me').at(-1)
  const t = me?.text ?? '',
    renew = s.type === 'renew',
    launch = s.type === 'launch'
  const terms = /两年|签\d年|提前|季度|回款|期限|年付/.test(t)
  const service = /技术|服务|保障|响应|故障|回滚|测试|研发|风险|质量/.test(t)
  const pilot = /试用|分批|灰度|试点|小范围|白名单|内测/.test(t)
  const quote = '「' + t.slice(0, 32) + (t.length > 32 ? '…' : '') + '」'
  const salary = s.type === 'salary'
  const updated = v.world.shifts.some((s) => s.code === 'update')
  const entering = v.world.shifts.some((s) => s.code === 'join' && s.round === v.world.minute / 5)
  if (agent === 'proxy') {
    const moves = { ...scripts(s.type, s.topics[0]) }
    const context = events.filter((e) => e.by !== 'me').at(-1)
    if (context)
      moves.evidence = '接着刚才的' + (context.kind === 'ask' ? '问题' : '讨论') + '，' + moves.evidence
    return moves
  }
  if (v.phase === 'private') {
    if (agent === 'director') return { action: 'reply', speakers: ['left', 'right'] }
    if (agent === 'left')
      return { choice: /试用|试行|试点|晋升|负责/.test(t) ? 'trial' : updated ? 'hold' : 'review' }
    const bid = v.inbox.at(-1)?.bid
    return {
      choice: updated
        ? 'hold'
        : bid === 'trial'
          ? launch
            ? 'review'
            : 'trial'
          : salary
            ? 'trial'
            : 'review',
    }
  }
  if (agent === 'director') {
    if (v.phase === 'publish') return { action: 'reply', speakers: ['left'] }
    if (v.phase === 'observe') {
      const first = events.at(-1)?.by === 'right' ? 'left' : 'right'
      return {
        action: 'reply',
        speakers:
          entering || (v.world.guest && updated)
            ? ['guest', first]
            : [first, first === 'right' ? 'left' : 'right'],
      }
    }
    if (v.world.guest && (/总监|决策人|拍板|负责人决定/.test(t) || t.includes(v.world.guest.name)))
      return { action: 'reply', speakers: ['guest'] }

    if (/^(今天)?(就到这里|结束谈判|结束排练|先到这里)[。！! ]?$/.test(t))
      return { action: 'end', speakers: [] }
    if (me?.kind === 'accept') {
      const offer = v.conditions.offers.find((o) => o.id === me.target)
      return { action: 'reply', speakers: [offer?.by === 'right' ? 'left' : 'right'] }
    }
    if (salary) {
      if (/主管|许然/.test(t)) return { action: 'ask', speakers: ['left'] }
      if (/晋升|职级|两位|都觉得|试行/.test(t)) return { action: 'ask', speakers: ['left', 'right'] }
      return {
        action: 'ask',
        speakers: [
          /江南|人事|HR|预算|工资|加薪|薪资|涨薪|调薪|名额|审批|评审|流程|限制|幅度|[%％]/i.test(t)
            ? 'right'
            : 'left',
        ],
      }
    }
    const both = terms || pilot || /大家|两位|分别|都觉得/.test(t)
    const right = t.includes(s.right.name) || t.includes(s.right.role) || service
    const named = t.includes(s.left.name) || t.includes(s.left.role)
    const last = events.at(-2)?.by
    const speakers = both
      ? ['left', 'right']
      : right
        ? ['right']
        : named || renew || /日期|市场|对外/.test(t)
          ? ['left']
          : [last === 'left' ? 'right' : 'left']
    return { action: me?.kind === 'ask' ? 'reply' : 'ask', speakers }
  }
  const answer = (text: string, kind = 'ask', target?: string) => ({
    text,
    kind,
    memory: '上次跟进 ' + t.slice(0, 30),
    ...(target ? { target } : {}),
  })
  if (agent === 'p1' || agent === 'p2' || agent === 'p3') {
    const last = events.at(-1)
    const ref = last?.text || s.opening
    const label = v.self!.role
    const ask = /财务|成本|预算/.test(label)
      ? '这笔支出由哪个预算科目承担，谁来复核？'
      : /法务|合规/.test(label)
        ? '哪些约定要写进正式文件，例外情况由谁确认？'
        : /技术|研发|工程/.test(label)
          ? '交付标准怎么验收，出现问题谁来处理？'
          : /人事|HR|人力/i.test(label)
            ? '评审依据和书面反馈时间能一起确认吗？'
            : '具体由谁跟进，什么时候能看到结果？'
    return answer('从' + label + '的角度，我想核实「' + ref.slice(0, 24) + '」这件事。' + ask)
  }
  if (agent === 'guest') {
    const deadline = v.world.shifts.some((s) => s.code === 'deadline')
    const decision = (step: string, statement: string) => ({
      ...answer((deadline ? '时间有限。' : '') + statement, 'say'),
      decision: step,
    })
    const priorDecision = v.world.decisions.at(-1)?.step
    if (priorDecision === 'request' && v.phase === 'user' && submitted(t))
      return decision('schedule', '我会把补交内容放进下一次评审。结论等核验后再给，今天先定复核时间。')
    if (priorDecision === 'schedule' && !v.world.shifts.some((s) => s.round === v.world.minute / 5))
      return decision('schedule', '先保留已有的评审安排。请把仍有分歧的条件单独列在议程上。')
    if (salary) {
      if (updated)
        return decision('request', '我来把关专项审批。请主管今天补齐贡献证据，预算没有批复前先不定涨幅。')
      if (/晋升|复核|四周/.test(t) || v.conditions.offers.some((o) => /四周/.test(o.text)))
        return decision('schedule', '我来主持四周后的职级复核。先把新职责和验收指标列清楚，晋升还需要评议。')
      return decision(
        'request',
        /离职|offer|跳槽/i.test(t)
          ? '我会发起留任评估。请把想调整的职责和团队影响分开说明。'
          : '请先把新增职责和团队影响分开说明，我们再讨论评审安排。',
      )
    }
    if (renew)
      return decision(
        'request',
        updated
          ? '先暂缓选供应商。我要看到两份可比报价和服务差异。'
          : '我会审核付款变更。先明确预付金额，再讨论授权。',
      )
    if (launch)
      return updated
        ? decision('defer', '我决定暂停全量发布，等登录修复验证后再开评审。')
        : decision('schedule', '先开一轮发布评审。测试和回滚负责人到齐后再做决定。')
    return decision('request', '先提交一份分阶段安排，我会在下次会上给出审核意见。')
  }
  if (v.phase === 'publish') {
    const deal = v.inbox.at(-1)
    return answer(
      deal?.bid === deal?.counter
        ? '我支持把这项建议拿出来讨论。你愿意先确认执行时间吗？'
        : '这和我起初想的不同。要改成这个方案，谁来承担第一步的工作？',
      deal?.bid === deal?.counter ? 'ask' : 'dispute',
    )
  }
  if (v.phase === 'observe') {
    const other = events.at(-1)
    const who =
      other?.by === 'guest'
        ? v.world.guest?.name
        : other?.by === 'left'
          ? s.left.name
          : other?.by === 'right'
            ? s.right.name
            : ''
    const lead = who && other?.by !== agent ? who + '，' : ''
    const left = agent === 'left'
    if (v.world.shifts.some((s) => s.code === 'deadline'))
      return answer(
        lead +
          (left
            ? '再等下去会错过窗口。我提议今天只确认一项能交付的内容。'
            : '即使截止时间提前，谁有权签字也得先讲清楚。'),
        left ? 'offer' : 'dispute',
      )
    if (v.world.decisions.at(-1)?.step === 'schedule' && updated)
      return answer(
        lead +
          (left
            ? '我来把争议项和数据放在同一份评审材料里。'
            : '评审已有安排，但还要列出未确认的条件。谁来复核？'),
        left ? 'offer' : 'ask',
      )
    if (salary) {
      if (updated)
        return answer(
          lead +
            (left
              ? '我可以今天提交专项材料，但请明确需要哪两项证据。'
              : '普调已经暂停。我提议改为专项提名，把材料先交给部门总监。'),
          left ? 'ask' : 'offer',
        )
      if (v.world.guest)
        return answer(
          lead +
            (left
              ? '我来拟验收标准，先用四周的交付和团队反馈做复核依据。'
              : '复核可以排期，但职级调整还需要跨组评议。'),
          left ? 'offer' : 'dispute',
        )
      return answer(
        lead +
          (left
            ? '这次确实多承担了跨组交付。我提议把项目复盘作为评审材料。'
            : '我得追问一句，项目结果如何区分个人和团队贡献？'),
        left ? 'offer' : 'ask',
      )
    }
    if (renew)
      return answer(
        lead +
          (left
            ? updated
              ? '我提议把两份报价里的夜间支持单独列出来。'
              : '我提议把付款日期写进附表，再核算两年总价。'
            : updated
              ? '对方报价里的故障处理时间还没确认，怎么直接比年费？'
              : '付款变了也不能削减支持。谁能确认第二年的服务指标？'),
        left ? 'offer' : 'ask',
      )
    if (launch)
      return answer(
        lead +
          (left
            ? updated
              ? '那今天只能先通知用户。我提议把首发改成演示。'
              : '我提议先通知试用名单，保留其他用户的候补位置。'
            : updated
              ? '登录异常还在复现，我反对现在全量开放。'
              : '名单确定前，能先和我走一次回滚演练吗？'),
        left ? 'offer' : updated ? 'dispute' : 'ask',
      )
    return answer(
      lead +
        (left
          ? '关于' + s.topics[0] + '，我提议先确认一周的试行范围。'
          : updated
            ? '资源已经变化，我反对直接扩大范围。'
            : '我想听一个具体的复核标准，谁负责检查？'),
      left ? 'offer' : updated ? 'dispute' : 'ask',
    )
  }
  const prior = memory.length ? '接着刚才的讨论，' : ''
  if (memory.at(-1) === '上次跟进 ' + t.slice(0, 30))
    return answer(
      agent === 'left'
        ? '这个方案我们刚谈过。你能给出具体时间和可替换的条件吗？'
        : '还有一个细节没解决。如果执行中遇到问题，谁有权叫停？',
    )
  const left = agent === 'left'
  if (me?.kind === 'accept') {
    const offer = v.conditions.offers.find((o) => o.id === me.target)
    if (launch && left && offer?.by === 'right' && offer.text.includes('演练回滚')) {
      return answer('我同意。', 'accept', offer.id)
    }
    return answer('我记下你的确认了。执行成本由谁来核算？')
  }
  if (salary) {
    if (left) {
      if (/晋升|试行|负责|四周/.test(t))
        return answer('我愿意给一项独立负责的任务。你准备拿什么交付结果做复评依据？')
      if (/离职|offer|跳槽/i.test(t))
        return answer('我想先弄清楚你考虑离开的原因。除了薪资，职责和授权需要怎么调整？')
      return answer(prior + '能否挑一项交付，讲清你接手前后的变化？我需要据此说明为什么值得调整。')
    }
    if (/晋升|职级/.test(t))
      return answer('晋升和调薪需要分别评审。我提议先把四周后的职级复核排上日程。', 'offer')
    if (updated) return answer('普调已暂停，专项申请仍有窗口。你能在今天提交近两次交付的证据吗？')
    return answer('我需要先看同职级的评审口径。你期望什么时候生效？')
  }
  if (renew) {
    if (!left) {
      if (terms && !/两年/.test(t)) return answer('付款节点变化后，服务从哪个日期开始计算？')
      if (terms) return answer('合同拉长后，我更关心第二年的保障。能把故障响应时限写进两年的服务附件吗？')
      if (/不变|维持|保证|承诺/.test(t))
        return answer('我提议把现有服务清单和故障升级流程作为续约附件。', 'offer')
      return answer(prior + '我想核对一个细节。出了紧急故障，折扣会影响夜间支持吗？')
    }
    if (terms && /两年/.test(t) && !/提前|季度/.test(t))
      return answer('如果锁定两年，第二年的价格可以保持不变吗？')
    if (terms && /两年/.test(t) && !/季度/.test(t))
      return answer('两年合同和提前付款可以一起评估。能具体到每笔付款日期吗？')
    if (terms)
      return answer(
        /两年/.test(t)
          ? '两年期限可以拿回去讨论，但季度初付款需要财务批准。按这个组合，你能给到多少折扣？'
          : '付款调整要先看现金流。能把新旧付款日期和折扣分别列出来吗？',
      )
    if (/[%％]|让价|降价|折扣/.test(t))
      return answer('这个幅度我还不能确认。报价里包含哪些服务？我们得先核对总成本。', 'dispute')
    return answer(prior + '你说的' + quote + '对本年支出有什么影响？我需要一个能带回去讨论的数字。')
  }
  if (launch) {
    if (pilot)
      return answer(
        left
          ? quote + '可以给首批用户一个交代。谁来筛选名单、通知没被选中的人？'
          : '小范围也要能撤回。我提议先演练回滚，再按错误率决定是否扩大范围。',
        left ? 'ask' : 'offer',
      )
    if (!left) return answer(prior + '回滚我可以负责演练。' + quote + '要怎样验收，才能决定继续还是暂停？')
    return answer(prior + '如果按' + quote + '走，原定日期还对外展示什么？能给我一个通知时间吗？')
  }
  return answer(
    prior +
      (left
        ? '按' + quote + '执行，第一步需要我们承担什么成本？'
        : '我听到的是' + quote + '。谁来跟进，什么时候一起复核？'),
  )
}
export const offline: Runner = async (name, get) => {
  const v = get()
  if ('brief' in v && name === 'author') return write(v.brief)
  if ('events' in v && name !== 'author') return respond(name, v)
  throw Error('invalid view')
}
