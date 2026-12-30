const test = require('node:test')
const assert = require('node:assert/strict')
const { create, advance, insight, compareWithAI, project } = require('../dist/modules/room/core')
const { offline } = require('../dist/modules/room/offline')
const { modelConfig } = require('../dist/modules/room/runtime')
test('DeepSeek key is opt-in and can never be redirected to a custom base', () => {
  const env = { DEEPSEEK_API_KEY: 'example', REHEARSAL_BASE_URL: 'https://invalid.example/v1' }
  assert.equal(modelConfig(env), undefined)
  assert.equal(modelConfig({ ...env, REHEARSAL_PROVIDER: 'deepseek' }).base, 'https://api.deepseek.com')
  assert.equal(modelConfig({ ...env, REHEARSAL_PROVIDER: 'deepseek', DEEPSEEK_API_KEY: '' }), undefined)
})
test('a live scenario must have its own world', async () => {
  const { scene } = await create('谈续约', 'offline', offline)
  await assert.rejects(
    create('谈续约', 'live', async () => ({ ...scene, setting: undefined })),
    /format/,
  )
})
test('AI review is grounded in public nodes, a rewrite cannot import future dialogue', async () => {
  const base = await create('谈加薪', 'offline', offline)
  const a = await advance(base, { branch: 0, text: '独有路径记号' }, offline)
  const b = await advance(a, { branch: 0, before: 0, text: '具体时间如何安排？' }, offline)
  const room = { ...b, mode: 'live' }
  const node = project(room).branches[1].graph.find((n) => n.kind === 'person')
  const answer = { focus: node.id, summary: '双方正在讨论安排', suggestion: '能提前一天确认时间吗？' }
  assert.deepEqual(
    await insight(room, 1, async (name, read) => {
      assert.equal(name, read().task === 'rewrite' ? 'proxy' : 'reviewer')
      assert.doesNotMatch(JSON.stringify(read()), /独有路径记号|memory|limit|goal|inbox|caucus/)
      if (read().task === 'rewrite') {
        assert.equal(read().nodes.length, 1)
        assert.ok(!JSON.stringify(read()).includes('具体时间如何安排'))
        return { suggestion: answer.suggestion }
      }
      return { focus: answer.focus, summary: answer.summary }
    }),
    answer,
  )
  await assert.rejects(
    insight(room, 1, async () => ({ summary: answer.summary, focus: '999-left' })),
    /format/,
  )
  const { summary, suggestion } = answer
  const later = await advance(b, { branch: 1, text: '请明确最终的反馈时间。' }, offline)
  const compared = await compareWithAI({ ...later, mode: 'live' }, 0, 1, async (name, read) => {
    const view = read()
    if (view.task === 'compare') {
      assert.deepEqual(view.sides[0].followUp, [])
      assert.equal(view.sides[1].followUp[0].text, '请明确最终的反馈时间。')
      assert.equal(view.sides[1].followUp.at(-1).text, later.branches[1].turns.at(-1).events.at(-1).text)
      assert.equal(view.sides[1].followUp.at(-1).round, 2)
    } else assert.doesNotMatch(JSON.stringify(view), /最终的反馈时间/)

    assert.equal(name, read().task === 'rewrite' ? 'proxy' : 'reviewer')
    assert.doesNotMatch(JSON.stringify(read()), /memory|limit|goal|inbox|caucus/)
    return read().task === 'rewrite' ? { suggestion } : { summary }
  })
  assert.equal(compared.suggestion, suggestion)
  assert.equal(compared.sides[0].quotes[0].text, '独有路径记号')
})
test('malformed generations share a bounded retry budget and cannot mutate history', async () => {
  const base = await create('谈续约', 'offline', offline)
  const attempts = []
  const run = async (agent, get, repair) => {
    attempts.push([agent, !!repair])
    if (!repair) return {}
    return offline(agent, get)
  }
  run.repairs = 1
  await assert.rejects(advance(base, { branch: 0, text: '提出报价' }, run), /format/)
  assert.equal(run.repairs, 0)
  assert.deepEqual(attempts.slice(0, 2), [
    ['director', false],
    ['director', true],
  ])
  assert.equal(attempts.length, 3)
  assert.equal(base.branches[0].turns.length, 0)
})
test('semantic signals can change the world, only the actor can reveal its clue', async () => {
  const base = await create('谈加薪', 'offline', offline)
  const room = { ...base, mode: 'live' }
  const turn = await advance(room, { branch: 0, text: '我们换个安排吧。' }, async (name) => {
    if (name === 'director') return { action: 'reply', speakers: ['left'], trigger: 'both', intent: 'offer' }
    if (name === 'guest') return { kind: 'ask', text: '谁可以核实？', memory: '等待答复' }
    return { kind: 'say', reveal: true, text: '我来补充一条信息。', memory: '复核' }
  })
  const b = project(turn).branches[0]
  assert.equal(b.turns[0].events[0].kind, 'offer')
  assert.deepEqual(
    b.world.shifts.map((s) => s.code),
    ['update', 'join'],
  )
  assert.deepEqual(
    b.world.clues.map((c) => c.by),
    ['left'],
  )
  const fork = await advance(turn, { branch: 0, before: 0, text: '聊聊项目成果' }, async (name) =>
    name === 'director'
      ? { action: 'ask', speakers: ['left'], trigger: 'none' }
      : { kind: 'ask', text: '你想先讨论哪个？', memory: '跟进', reveal: false },
  )
  const second = project(fork).branches[1].world
  assert.equal(second.clues.length + second.shifts.length, 0)
})

test('GLM uses only its fixed provider and never falls through to a different key', () => {
  const env = {
    REHEARSAL_PROVIDER: 'zhipu',
    REHEARSAL_BASE_URL: 'https://invalid.example',
    REHEARSAL_API_KEY: 'fake',
    REHEARSAL_MODEL: 'other',
  }
  assert.equal(modelConfig(env), undefined)
  const config = modelConfig({ ...env, ZHIPU_API_KEY: 'test' })
  assert.equal(config.base, 'https://open.bigmodel.cn/api/paas/v4')
  assert.equal(config.model, 'glm-4.5-flash')
  assert.equal(config.key, 'test')
})
test('GLM decision maker sees the latest speaker once and cannot replay the prior exchange', () => {
  const { modelInput, checkReply } = require('../dist/modules/room/runtime')
  const view = {
    scene: { left: { name: '林' }, right: { name: '江' } },
    world: { decisions: [], shifts: [], clues: [] },
    self: { name: '方' },
    memory: [],
    events: [{ by: 'me', text: '请明确评审日期。' }],
  }
  const input = modelInput('guest', view)
  assert.deepEqual(input.recent, [])
  assert.equal(input.latest.line, view.events[0].text)
  assert.throws(() => checkReply('guest', view, { text: '请明确评审日期！' }), /format/)
  checkReply('guest', view, { text: '我先核对一下材料。' })
})
test('director sees latest message once and a seat cannot repeat its last line verbatim', () => {
  const { modelInput, checkReply } = require('../dist/modules/room/runtime')
  const view = {
    scene: {},
    phase: 'user',
    world: {},
    conditions: { questions: ['duplicate'] },
    events: [
      { by: 'left', text: '请明确交付节点。' },
      { by: 'me', text: '周四如何？' },
    ],
  }
  const input = modelInput('director', view)
  assert.equal(input.latest.text, '周四如何？')
  assert.doesNotMatch(JSON.stringify(input.recent), /周四如何/)
  assert.ok(!('conditions' in input))
  const seat = { ...view, self: { name: '林' } }
  assert.throws(() => checkReply('left', seat, { text: '请明确交付节点！' }), /format/)
  checkReply('left', seat, { text: '周四可以，请补充验收单。' })
})
test('paired decision highlights can only cite a public user line on the right path before its decision', async () => {
  const { selectEvidence } = require('../dist/modules/room/core')
  const report = {
    round: 3,
    sides: [1, 3].map((branch) => ({
      branch,
      decision: { round: 5, text: '待核实' },
      quotes: [{ round: 3, by: 'me', text: '哪个节点？' }],
      followUp: [
        { round: 4, by: 'left', text: '周五' },
        { round: 5, by: 'me', text: '能否提前？' },
        { round: 6, by: 'me', text: '不应提前引用' },
      ],
    })),
  }
  const result = await selectEvidence(report, async (_, read) => {
    assert.doesNotMatch(JSON.stringify(read()), /不应提前引用/)
    return { first: 3, second: 5 }
  })
  assert.deepEqual(result, [
    { round: 3, text: '哪个节点？' },
    { round: 5, text: '能否提前？' },
  ])
  await assert.rejects(
    selectEvidence(report, async () => ({ first: 4, second: 6 })),
    /format/,
  )
})
test('策略代理不能把未公开的统计数字当成依据，改写前不能引用后续分支', async () => {
  const { explore } = require('../dist/modules/room/core')
  const base = await create('谈续约，采购要求降价30%', 'offline', offline)
  const later = await advance(base, { branch: 0, text: '同类产品降价了15％' }, offline)
  const live = { ...later, mode: 'live' }
  const before = structuredClone(live)
  const calls = []
  const injected = async (agent) => {
    calls.push(agent)
    return {
      evidence: '根据市场数据，同类产品价格平均下降了15%。',
      trade: '能否延长签约期？',
      boundary: '谁来批准？',
    }
  }
  await assert.rejects(explore(live, { branch: 0, from: 0 }, injected), /format/)
  assert.deepEqual(calls, ['proxy'])
  assert.deepEqual(live, before)
})
test('明确的第一人称报价不能被调度结果降为闲聊，也不构成成交', async () => {
  const base = await create('客户续约', 'offline', offline)
  const result = await advance(
    { ...base, mode: 'live' },
    { branch: 0, text: '我可以直接降价 10%。' },
    async (agent, get) =>
      agent === 'director' ? { action: 'reply', speakers: ['left'], intent: 'say' } : offline(agent, get),
  )
  const [quote] = project(result).branches[0].conditions.offers
  assert.equal(quote.by, 'me')
  assert.equal(quote.agreed, false)
})
