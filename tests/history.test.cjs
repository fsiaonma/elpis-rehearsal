const test = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const { create, advance, explore, compare, project } = require('../dist/modules/room/core')
const { offline } = require('../dist/modules/room/offline')
const { Archive, stamp, recall, describe } = require('../dist/modules/room/archive')
async function setup() {
  fs.mkdirSync('.test', { recursive: true })
  const dir = fs.mkdtempSync('.test/archive-')
  const owner = randomUUID(),
    id = randomUUID(),
    a = new Archive(dir)
  a.register(owner)
  let room = await create('调薪', 'offline', offline)
  room = await advance(room, { branch: 0, observe: true }, offline)
  room = await advance(room, { branch: 0, observe: true }, offline)
  room = await explore(room, { branch: 0, from: 2 }, offline)
  a.create(owner, id, room)
  return { owner, id, dir, a, room }
}
test('reload preserves private memory and identity of shared turns without storing plaintext', async () => {
  const { owner, id, dir, room } = await setup()
  const db = new Archive(dir)
  const restored = db.read(owner, id)
  assert.deepEqual(restored.room, room)
  assert.deepEqual(project(restored.room), project(room))
  assert.equal(compare(restored.room, 1, 3).round, 3)
  assert.equal(restored.room.branches[2].turns[0], restored.room.branches[0].turns[0])
  const other = randomUUID()
  db.register(other)
  assert.deepEqual(db.history(other).rooms, [])
  assert.throws(() => db.read(other, id), /denied/)
  assert.doesNotMatch(JSON.stringify(describe(restored)), /goal|limit|memory|inbox|caucus/)
  const file = fs.readdirSync(dir, { recursive: true }).find((n) => n.endsWith('.room'))
  const bytes = fs.readFileSync(path.join(dir, file))
  assert.ok(
    !bytes.includes(owner) &&
      !bytes.includes(room.scene.left.limit) &&
      !bytes.includes(Buffer.from(room.scene.left.limit, 'utf16le')),
  )
  bytes[bytes.length - 1] ^= 1
  fs.writeFileSync(path.join(dir, file), bytes)
  assert.throws(() => db.read(owner, id), /storage/)
  assert.equal(db.history(owner).unreadable, 1)
})
test('saved reviews stay at their original branch lengths and survive concurrent changes', async () => {
  const { owner, id, dir, a, room } = await setup()
  const record = a.read(owner, id)
  const pair = stamp(room, 1, 2),
    note = stamp(room, 2)
  a.remember(owner, id, 0, pair, { summary: '对照一', suggestion: '建议一' }, 'test')
  const focus = project(room).branches[2].graph.at(-1).id
  const original = { focus, summary: '第一个转折', suggestion: '第一次尝试' }
  a.remember(owner, id, 0, note, original, 'test')
  const next = await advance(room, { branch: 2, text: '第五轮的新标记' }, offline)
  a.commit(owner, id, record.revision, next, 2)
  const db = new Archive(dir)
  const saved = db.read(owner, id)
  assert.throws(() => a.commit(owner, id, record.revision, next, 1), /conflict/)
  assert.throws(() => a.remember(owner, id, 0, pair, original, 'test'), /conflict/)
  assert.equal(saved.revision, 1)
  assert.equal(saved.active, 2)
  assert.equal(saved.reviews.length, 2)
  assert.deepEqual(recall(saved, note), original)
  assert.equal(recall(saved, pair).sides[1].last, 4)
  assert.equal(recall(saved, pair).summary, '对照一')
  assert.doesNotMatch(JSON.stringify(recall(saved, pair)), /第五轮的新标记/)
  assert.notDeepEqual(stamp(saved.room, 1, 2), pair)
})

test('legacy timeout can continue in place with a direct guest reply and keeps prior snapshots', async () => {
  const { owner, id, a, room: base } = await setup()
  let room = base
  for (let i = 4; i < 12; i++) room = await advance(room, { branch: 1, text: '能核对材料吗？' }, offline)
  const last = room.branches[1].turns[11]
  last.end = true
  last.events = [{ by: 'right', id: '12-right', kind: 'ask', text: '这项申请还缺哪项证明？' }]
  room.mode = 'live'
  a.commit(owner, id, 0, room, 1)
  const pair = stamp(room, 1, 2)
  const old = a.remember(owner, id, 1, pair, { summary: '对比', suggestion: '表达' }, 'test')
  const saved = a.read(owner, id)
  assert.equal(project(saved.room).branches[1].turns[11].end, false)
  assert.equal(describe(saved).branches[1].ended, false)
  const next = await advance(saved.room, { branch: 1, respond: true }, async (agent, read) => {
    assert.equal(agent, 'guest')
    assert.equal(read().events.at(-1).id, '12-right')
    assert.deepEqual(read().inbox, [])
    return { kind: 'say', text: '请补充签收回执。', decision: 'request', memory: '待提交' }
  })
  a.commit(owner, id, 1, next, 1)
  const result = a.read(owner, id)
  assert.deepEqual(result.room.branches[1].turns.slice(0, 12), saved.room.branches[1].turns)
  assert.deepEqual(result.room.branches[2], saved.room.branches[2])
  assert.deepEqual(recall(result, pair), old)
  const response = project(result.room).branches[1]
  assert.equal(response.turns.length, 13)
  assert.equal(response.turns.at(-1).events.length, 1)
  assert.equal(response.turns.at(-1).events[0].replyTo, '12-right')
  assert.equal(response.graph.find((n) => n.id === '13-guest').parent, '12-right')
  await assert.rejects(advance(next, { branch: 1, respond: true }, offline), /invalid/)
  const end = await advance(saved.room, { branch: 1, before: 11, text: '今天就到这里' }, offline)
  assert.equal(project(end).branches.at(-1).turns.at(-1).end, true)
  await assert.rejects(advance(end, { branch: end.branches.length - 1, text: '继续' }, offline), /ended/)
})
