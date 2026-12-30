const { test } = require('node:test')
const assert = require('node:assert/strict')
const { create, advance, project, contextFor, explore, compare } = require('../dist/modules/room/core')
const { offline } = require('../dist/modules/room/offline')
const open = () => create('明天和主管、HR谈加薪，我想涨薪 30%。私密：我不愿意离职。', 'offline', offline)
const step = (room, run = offline) => advance(room, { branch: 0, observe: true }, run)
test('旁听不假冒用户，先私下协商再公开，访客和调度器不能读取磋商记录', async () => {
  const r = await open()
  const seen = []
  const one = await step(r, (agent, get) => {
    seen.push([agent, get()])
    return offline(agent, get)
  })
  const path = one.branches[0].turns
  assert.ok(path[0].caucus)
  assert.equal(seen.length, 3)
  assert.ok(seen[2][1].inbox.length)
  const out = project(one).branches[0].turns[0]
  assert.equal(out.events.length, 0)
  assert.equal(out.kind, 'private')
  assert.doesNotMatch(JSON.stringify(out), /caucus|inbox|memory|goal|bid|counter/)
  for (const who of ['director', 'guest']) assert.equal(contextFor(one, path, who).inbox.length, 0)
  const two = await step(one)
  const pub = project(two).branches[0].turns[1]
  assert.ok(pub.events.length === 2 && pub.events.every((e) => e.by !== 'me'))
  assert.ok(pub.events.some((e) => e.kind === 'offer'))
  assert.equal(
    compare(await advance(one, { branch: 0, before: 0, text: '聊聊职责' }, offline), 0, 1).round,
    1,
  )
})
test('线索按角色可见，发问解锁，回到前一轮清除未来公开信息和决策人', async () => {
  const room = await open()
  const fact = contextFor(room, [], 'right').clue
  assert.ok(fact && !JSON.stringify([project(room), contextFor(room, [], 'left')]).includes(fact))
  const r = await advance(room, { branch: 0, text: 'HR，调薪预算有哪些限制？' }, offline)
  assert.ok(JSON.stringify(project(r)).includes(fact))
  const joined = await advance(r, { branch: 0, text: '我有外部 offer，想请总监评估。' }, offline)
  const live = project(joined).branches[0]
  assert.ok(live.world.guest)
  assert.ok(live.turns.at(-1).events.some((e) => e.by === 'guest'))
  const fork = await advance(joined, { branch: 0, before: 0, text: '先讨论我的工作成果。' }, offline)
  const fresh = project(fork).branches[1]
  assert.ok(!fresh.world.guest && !JSON.stringify(fresh).includes(fact))
})
test('三条路径同源，两轮独立推进，因果边只指向本路径已存在的节点', async () => {
  const seed = await open()
  const out = await explore(seed, { branch: 0, from: 0 }, offline)
  const branches = project(out).branches
  assert.equal(branches.length, 4)
  assert.equal(branches[0].turns.length, 0)
  assert.equal(new Set(branches.slice(1).map((b) => b.turns[0].events[0].text)).size, 3)
  assert.ok(new Set(branches.slice(1).map((b) => JSON.stringify(b.world))).size > 1)
  for (const b of branches.slice(1)) {
    assert.equal(b.turns.length, 2)
    const ids = new Set()
    for (const node of b.graph) {
      assert.equal(ids.has(node.id), false)
      if (node.parent) assert.ok(ids.has(node.parent))
      ids.add(node.id)
      if (node.speech)
        assert.ok(b.turns[node.round - 1].events.some((e) => e.id === node.speech && e.text === node.text))
    }
    assert.ok(b.graph.length >= 5)
  }
  assert.equal(compare(out, 0, 1).sides[0].quotes.length, 0)
  assert.ok(compare(out, 1, 2).sides[0].quotes.length)
  const next = await advance(out, { branch: 2, text: '继续谈这个条件' }, offline)
  assert.deepEqual(next.branches[1], out.branches[1])
})
test('策略代理和三组角色只读前缀，任一路失败均不污染原房间', async () => {
  const seed = await advance(await open(), { branch: 0, text: '未来秘密标志331' }, offline)
  let calls = 0
  await assert.rejects(
    explore(seed, { branch: 0, from: 0 }, async (agent, get) => {
      const v = get()
      assert.ok(!JSON.stringify(v).includes('331'))
      if (agent === 'proxy') assert.ok(!v.self && !v.clue && !v.inbox.length)
      if (++calls === 5) throw Error('fault')
      return offline(agent, get)
    }),
    /fault/,
  )
  assert.equal(seed.branches.length, 1)
  await assert.rejects(explore(seed, { branch: 0, from: 2 }, offline))
})
test('决策者只能调整评审进度，不能越权签约，回退撤销程序性决定', async () => {
  const s = await open()
  const active = await advance(s, { branch: 0, text: '请总监安排我的晋升复核。' }, offline)
  assert.equal(project(active).branches[0].world.decisions.at(-1).step, 'schedule')
  const restored = await advance(active, { branch: 0, before: 0, text: '先对照岗位职责' }, offline)
  assert.equal(project(restored).branches[1].world.decisions.length, 0)
  assert.ok(
    project(active).branches[0].graph.some((n) => n.id === '1-guest-decision' && n.parent === '1-guest'),
  )
  for (const bad of [
    { kind: 'offer', text: '批了', memory: 'ok', decision: 'schedule' },
    { kind: 'say', text: '批了', memory: 'ok', decision: 'approved' },
  ])
    await assert.rejects(
      advance(s, { branch: 0, text: '请总监复核' }, (agent, get) =>
        agent === 'guest' ? bad : offline(agent, get),
      ),
      /format/,
    )
})
test('平行推演不得操作已结束快照。越权成员不能提前出现或创建评审决定', async () => {
  const s = await open()
  const end = await advance(s, { text: '今天就到这里', branch: 0 }, offline)
  await assert.rejects(explore(end, { branch: 0, from: 1 }, offline), /ended/)
  for (const forced of ['guest', 'left']) {
    await assert.rejects(
      advance(s, { text: '了解一下', branch: 0 }, async (a) =>
        a === 'director'
          ? { speakers: [forced], action: 'ask' }
          : { kind: 'say', decision: 'schedule', text: '测试', memory: 'ok' },
      ),
      /format/,
    )
  }
})
test('缺材料、实际补交和另一条路径的暂缓决定互不覆盖', async () => {
  const r = await advance(await open(), { branch: 0, text: '总监，预算有什么要求？' }, offline)
  const before = await advance(r, { branch: 0, text: '总监，我现在不能提交材料。' }, offline)
  const later = await advance(before, { branch: 0, text: '我已提交两项交付材料。' }, offline)
  assert.equal(project(before).branches[0].world.decisions.at(-1).step, 'request')
  assert.equal(project(later).branches[0].world.decisions.at(-1).step, 'schedule')
  const fork = await advance(later, { branch: 0, before: 2, text: '我下周再来确认。' }, offline)
  assert.equal(project(fork).branches[1].world.decisions.at(-1).step, 'request')
  const delay = await advance(
    await create('合伙人讨论上线', 'offline', offline),
    { branch: 0, text: '登录异常，还要全量上线吗？' },
    offline,
  )
  assert.equal(project(delay).branches[0].world.decisions.at(-1).step, 'defer')
})
