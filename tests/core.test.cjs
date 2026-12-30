const test = require('node:test')
const assert = require('node:assert/strict')
const { create, advance, project, compare, contextFor, ledger } = require('../dist/modules/room/core')
const { offline } = require('../dist/modules/room/offline')
const brief = '我和客户谈续约。采购要求降价 30%，我最多接受 10%。技术负责人担心服务缩水。'
const start = () => create(brief, 'offline', offline)
const say = (r, text, before, run = offline) => advance(r, { branch: 0, before, text }, run)
test('只有公开事实进入角色和浏览器，私有目标和记忆分座隔离', async () => {
  const r = await start()
  const seen = []
  const after = await say(r, '服务怎么保障？', undefined, async (name, get) => {
    seen.push(get())
    return offline(name, get)
  })
  assert.doesNotMatch(JSON.stringify([project(after), seen]), /10\s*%|最多接受/)
  assert.match(JSON.stringify(project(after)), /30%/)
  const a = contextFor(after, after.branches[0].turns, 'left')
  const b = contextFor(after, after.branches[0].turns, 'right')
  assert.notEqual(a.self.goal, b.self.goal)
  assert.ok(!JSON.stringify(a).includes(b.self.goal))
  assert.ok(b.memory.length && !a.memory.length)
  assert.doesNotMatch(JSON.stringify(project(after)), /goal|limit|memory|prompt/)
})
test('回到任意轮前，复制快照且复盘逐条引用', async () => {
  let r = await say(await start(), '我们先核对范围。')
  r = await say(r, '我可以直接降价 10%')
  r = await say(r, '未来标记 481')
  const original = structuredClone(r)
  const s = await say(r, '如果签两年，并将回款提前到季度初，我们可以谈折扣', 1, async (name, get) => {
    assert.doesNotMatch(JSON.stringify(get()), /481|10%/)
    return offline(name, get)
  })
  assert.deepEqual(r, original)
  assert.deepEqual(s.branches[0], original.branches[0])
  assert.equal(s.branches[1].turns.length, 2)
  assert.deepEqual(s.branches[1].turns[0], r.branches[0].turns[0])
  const diff = compare(s, 0, 1)
  assert.equal(diff.round, 2)
  assert.ok(diff.suggestion && diff.sides.length === 2)
  for (const side of diff.sides) {
    assert.ok(side.quotes.length >= 2)
    for (const q of side.quotes)
      assert.ok(
        s.branches[side.branch].turns[q.round - 1].events.some((e) => e.text === q.text && e.by === q.by),
      )
  }
  await assert.rejects(say(r, '越界', 4))
})
test('提议、单方确认、共同接受分开，不能确认不存在的条件', () => {
  const p = { id: '1-me', by: 'me', kind: 'offer', text: '我可以让 10%' }
  const yes = (by) => ({ by, kind: 'accept', text: '明确同意', target: p.id })
  const get = (...events) => ledger([{ events }]).offers[0]
  assert.equal(get(p).agreed, false)
  assert.equal(get(p, yes('left'), yes('left')).agreed, false)
  assert.equal(get(p, yes('left'), yes('right')).agreed, true)
  assert.throws(() => ledger([{ events: [yes('left')] }]))
})
test('未知分批提议影响合伙人回应，调度可只追问一人', async () => {
  const room = await create('和两位合伙人讨论延期上线', 'offline', offline)
  const r = await say(room, '建议先给 47 家书店试用，按区分批。')
  const turn = r.branches[0].turns[0]
  assert.deepEqual(
    turn.events.map((x) => x.by),
    ['me', 'left', 'right'],
  )
  assert.notEqual(turn.events[1].text, turn.events[2].text)
  assert.match(turn.events[1].text, /47/)
  assert.notDeepEqual(project(r).scene.topics, project(await start()).scene.topics)
  const next = await say(r, '回滚由谁负责？')
  assert.equal(next.branches[0].turns[1].events.length, 2)
})
test('错误原子回滚、可重试、严格校验、不限轮次且限制每轮调用', async () => {
  let room = await start()
  for (const bad of [
    () => {
      throw Error('timeout')
    },
    () => ({ speakers: ['left', 'left', 'right'] }),
    () => ({ speakers: ['left'], action: 'ask', reason: 'hidden' }),
  ])
    await assert.rejects(say(room, '可以降价', undefined, bad))
  assert.equal(room.branches[0].turns.length, 0)
  for (let i = 0; i < 27; i++) {
    let calls = 0
    room = await say(room, '如果签两年，回款提前呢？', undefined, (n, g) => {
      calls++
      return offline(n, g)
    })
    assert.ok(calls <= 3)
  }
  assert.equal(room.branches[0].turns.length, 27)
  assert.equal(room.branches[0].turns.at(-1).end, false)
  const closed = await say(room, '今天就到这里')
  await assert.rejects(say(closed, '再来'), /ended/)
  assert.equal((await say(closed, '重试', 25)).branches[1].turns.length, 26)
  assert.equal((await say(room, '重试', 0)).branches.length, 2)
})
test('调度结束后禁止续写，可以回到结束前', async () => {
  const r = await say(await start(), '今天就到这里')
  assert.equal(r.branches[0].turns[0].end, true)
  await assert.rejects(say(r, '再提一个条件'))
  assert.equal((await say(r, '请技术方回应', 0)).branches[1].turns.length, 1)
})
test('拒绝把角色私有字段混入模型公开输出', async () => {
  const base = await start()
  await assert.rejects(
    create('续约', 'live', async () => ({ ...base.scene, opening: base.scene.right.limit })),
    /format/,
  )
  await assert.rejects(
    say(base, '请采购回应', undefined, (n, g) =>
      n === 'director' ? offline(n, g) : { kind: 'say', text: base.scene.left.goal, memory: '准备核对' },
    ),
    /format/,
  )
})
test('三方确认仅限具体事项，不能扩大到整个上线提议', async () => {
  const r = await say(await create('和两位合伙人讨论延期上线', 'offline', offline), '建议分批试用')
  const o = project(r).branches[0].conditions.offers.find((o) => o.by === 'right')
  const agreed = await advance(r, { branch: 0, text: '接受', accept: o.id }, offline)
  const list = project(agreed).branches[0].conditions.offers
  assert.deepEqual(
    list.map((x) => x.agreed),
    [false, true],
  )
  assert.equal(project(r).branches[0].conditions.offers[1].agreed, false)
})
test('显式私密段落在构建场景前丢弃', async () => {
  const r = await create('讨论房租。私密：现金仅够两周，下月想搬走。', 'offline', async (n, g) => {
    assert.doesNotMatch(JSON.stringify(g()), /两周|搬走/)
    return offline(n, g)
  })
  assert.doesNotMatch(JSON.stringify(project(r)), /两周|搬走/)
})

test('explicit close never generates another role reply, a question mentioning a close stays live', async () => {
  const base = { ...(await start()), mode: 'live' }
  const close = await say(base, '今天就到这里，谢谢大家。', undefined, () =>
    assert.fail('unneeded generation'),
  )
  const t = close.branches[0].turns[0]
  assert.equal(t.end, true)
  assert.deepEqual(
    t.events.map((e) => e.by),
    ['me'],
  )
  const question = await say(base, '今天就到这里之前，谁能答复？')
  assert.equal(question.branches[0].turns[0].end, false)
})
