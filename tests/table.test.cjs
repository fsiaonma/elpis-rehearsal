const test = require('node:test')
const assert = require('node:assert/strict')
const { create, advance, project, contextFor, compare, explore } = require('../dist/modules/room/core')
const { offline } = require('../dist/modules/room/offline')
const start = () => create('我和主管、HR 谈加薪', 'offline', offline)
const step = (room, cmd, run = offline) => advance(room, { branch: 0, ...cmd }, run)
const first = { name: '陆宁', role: '财务伙伴', focus: '独立标记测试甲' }
const second = { name: '沈云', role: '法务', focus: '独立标记测试乙' }
test('点名顺序决定接力，新增座位的记忆、立场和私聊隔离', async () => {
  let room = await step(await start(), { observe: true })
  room = await step(room, { invite: first })
  room = await step(room, { invite: second })
  const order = ['p2', 'p1', 'right', 'left']
  const next = await step(room, { text: '请分别说说怎么做？', address: order }, async (agent, get) => {
    const v = get()
    if (agent === 'p2' || agent === 'p1') {
      assert.equal(v.self.goal, agent === 'p2' ? second.focus : first.focus)
      assert.equal(v.inbox.length, 0)
      assert.equal(v.clue, undefined)
      assert.equal(v.events.at(-1).by, agent === 'p2' ? 'me' : 'p2')
      return { kind: 'ask', memory: '私有' + agent, text: agent + '的质疑' }
    }
    assert.doesNotMatch(JSON.stringify(v), /独立标记|私有p/)
    return offline(agent, get)
  })
  const turns = next.branches[0].turns
  assert.deepEqual(
    turns.at(-1).events.map((x) => x.by),
    ['me', ...order],
  )
  assert.deepEqual(
    turns
      .at(-1)
      .events.slice(1)
      .map((x) => x.replyTo),
    ['4-me', '4-p2', '4-p1', '4-right'],
  )
  assert.deepEqual(contextFor(next, turns, 'p2').memory, ['私有p2'])
  assert.doesNotMatch(JSON.stringify(contextFor(next, turns, 'p2')), /独立标记测试甲|私有p1/)
  assert.doesNotMatch(JSON.stringify(project(next)), /独立标记|私有p|caucus/)
  assert.ok(project(next).branches[0].graph.some((n) => n.title.includes('沈云') && n.kind === 'person'))
})
test('入席只在所在时间点之后生效，改写和三条推演路径不含未来角色', async () => {
  const room = await step(await start(), { invite: first })
  const s = await step(room, { text: '谁来确认？', address: ['p1'] })
  const fork = await step(s, { before: 0, text: '换个提议' })
  assert.equal(project(fork).branches[1].world.members.length, 0)
  assert.deepEqual(fork.branches[0], s.branches[0])
  assert.equal(compare(fork, 0, 1).round, 1)
  const worlds = await explore(s, { branch: 0, from: 0 }, offline)
  assert.doesNotMatch(JSON.stringify(worlds.branches.slice(1)), /陆宁|独立标记/)
  await assert.rejects(step(s, { before: 0, text: '谁来确认？', address: ['p1'] }), /invalid/)
})
test('拒绝未入席、重复或越权的发言，失败后不写入半轮', async () => {
  const r = await step(await start(), { invite: first })
  await assert.rejects(step(r, { invite: first }), /duplicate/)
  for (const address of [['guest'], ['p2'], ['p1', 'p1'], []])
    await assert.rejects(step(r, { observe: true, address }), /invalid/)
  const copy = structuredClone(r)
  for (const extra of [
    { decision: 'preapprove' },
    { kind: 'offer' },
    { kind: 'accept' },
    { reveal: true },
    { text: first.focus },
  ]) {
    await assert.rejects(
      step(r, { observe: true, address: ['left', 'p1'] }, (by, get) =>
        by === 'p1'
          ? Promise.resolve({ text: '可以', memory: '测试', kind: 'say', ...extra })
          : offline(by, get),
      ),
      /format/,
    )
  }
  assert.deepEqual(r, copy)
})
test('可邀请决策人和三位新增成员，六人依次回应，签约主体保持不变', async () => {
  let r = await start()
  for (const invite of ['guest', first, second, { role: '研发', name: '王诚' }]) r = await step(r, { invite })
  await assert.rejects(step(r, { invite: { role: '产品', name: '林晨' } }), /full/)
  const order = ['p1', 'left', 'p2', 'right', 'p3', 'guest']
  const x = await step(r, { address: order, observe: true })
  assert.deepEqual(
    x.branches[0].turns.at(-1).events.map((e) => e.by),
    order,
  )
  assert.equal(project(x).branches[0].world.minute, 5)
  assert.equal(project(x).branches[0].world.guest.name, '方珂')
})
test('只逐条预览通过校验的公开发言，后续失败时原路径不变', async () => {
  const room = await step(await start(), { invite: first })
  const saved = structuredClone(room)
  const seen = []
  const run = async (by, get) => (by === 'right' ? { text: '不完整' } : offline(by, get))
  run.onPublicLine = (line) => seen.push(line)
  await assert.rejects(
    step(room, { text: '大家分别说说。', address: ['left', 'p1', 'right'] }, run),
    /format/,
  )
  assert.deepEqual(
    seen.map((x) => x.by),
    ['left', 'p1'],
  )
  assert.doesNotMatch(JSON.stringify(seen), /内部标记|独立标记|memory|inbox|focus/)
  assert.deepEqual(room, saved)
})
