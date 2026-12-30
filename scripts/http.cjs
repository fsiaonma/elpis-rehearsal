const assert = require('node:assert/strict')
const fs = require('node:fs')
const client = require('./client.cjs')
async function run() {
  const a = client(),
    b = client()
  const init = await a({ op: 'init' })
  assert.equal(typeof init.configured, 'boolean')
  await b({ op: 'init' })
  assert.equal((await a({ op: 'init' }, undefined, false)).code, 445)
  const text = '我和客户谈续约，采购要求降价30%，我最多接受10%。'
  const marker = 'HTTP隐私哨兵' + Date.now()
  if (!init.configured) assert.equal((await a({ op: 'create', text, mode: 'live' })).error, 'config')
  const room = await a({ op: 'create', mode: 'offline', text })
  const id = room.id
  assert.ok(id)
  assert.doesNotMatch(JSON.stringify(room), /10%|goal|limit|flex|memory/)
  const cmd = { op: 'turn', id, revision: 0, branch: 0, text: marker + '可以降价 10%' }
  for (const c of [
    { op: 'get', id },
    { op: 'replay', id, branch: 0, through: 1, other: 1, otherThrough: 1 },
    { op: 'respond', revision: 0, id, branch: 0 },
    { op: 'observe', revision: 0, id, branch: 0 },
    { op: 'explore', id, revision: 0, branch: 0, from: 0 },
    cmd,
    { op: 'insight', id, revision: 0, branch: 0 },
    { op: 'compare', id, a: 0, b: 1 },
  ])
    assert.equal((await b(c)).status, 403)
  assert.equal((await b({ ...cmd, owner: 'self' })).status, 400)
  assert.equal((await a(null, '/api/ai/agent/list')).code, 40301)
  assert.equal((await a({ agent: 'left', input: marker }, '/api/ai/agent/run')).code, 40301)
  assert.equal((await a(null, '/api/ai/trace/123')).code, 40401)
  const replies = await Promise.all([a(cmd), a(cmd)])
  assert.deepEqual(replies.map((r) => r.status).sort(), [201, 409])
  const fork = await a({ ...cmd, before: 0, revision: 1, text: '签两年可以提前回款吗？' })
  assert.equal(fork.branches.length, 2)
  assert.ok(!JSON.stringify(fork.branches[1]).includes(marker))
  assert.ok((await a({ op: 'get', id })).branches[0].turns[0].events[0].text.includes(marker))
  const review = await a({ op: 'compare', id, a: 0, b: 1 })
  const history = await a({ op: 'history' })
  assert.equal(history.rooms.length, 1)
  assert.deepEqual((await b({ op: 'history' })).rooms, [])
  assert.equal(history.rooms[0].reviews.length, 1)
  const replay = { op: 'replay', id, branch: 0, through: 1, other: 1, otherThrough: 1 }
  assert.equal((await b(replay)).status, 403)
  assert.deepEqual(await a(replay), review)
  assert.equal((await a({ ...replay, through: 0 })).status, 400)
  let next = fork
  for (let i = 2; i <= 26; i++) {
    next = await a({ ...cmd, text: '可以说明交付节点吗？', branch: 1, revision: next.revision })
    assert.equal(next.branches[1].turns.length, i)
  }
  const later = await a({ ...cmd, branch: 1, before: 25, revision: next.revision })
  assert.equal(later.branches[2].turns.length, 26)
  const longReview = await a({ op: 'compare', id, a: 1, b: 2 })
  assert.equal(longReview.round, 26)
  assert.deepEqual(await a({ ...replay, branch: 1, other: 2, through: 26, otherThrough: 26 }), longReview)
  assert.deepEqual(await a(replay), review)
  const more = await a({ op: 'explore', id, branch: 2, from: 26, revision: later.revision })
  assert.equal(more.branches[3].turns.length, 28)
  console.log('PASS long rehearsal, fork, projection and versioned history')
  console.log('PASS signature, cross-session denial, AI route denial, conflict, fork and restore')
  await new Promise((resolve) => setTimeout(resolve, 300))
  let count = 0
  for (const dir of ['logs', 'data', '.elpis', '.test/trace']) {
    if (!fs.existsSync(dir)) continue
    for (const file of fs.readdirSync(dir, { recursive: true })) {
      const path = dir + '/' + file
      if (!fs.statSync(path).isFile()) continue
      assert.ok(!fs.readFileSync(path, 'utf8').includes(marker))
      count++
    }
  }
  assert.ok(count > 0)
  console.log('PASS checked ' + count + ' local log / runtime files for request marker')
}
run().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
