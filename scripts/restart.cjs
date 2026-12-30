// Isolated from 8042, including the data directory. The same cookie stays in
// the client across cold starts, never in test output or on disk.
const { spawn } = require('node:child_process')
const assert = require('node:assert/strict')
const { once } = require('node:events')
const { setTimeout: delay } = require('node:timers/promises')
process.env.PORT = process.env.REHEARSAL_TEST_PORT || '9042'
const client = require('./client.cjs')
const browser = client(),
  stranger = client()
const live = process.argv.includes('--live')
let child
async function start(configured) {
  const env = { ...process.env, REHEARSAL_TEST: '1' }
  if (!configured) Object.assign(env, { REHEARSAL_PROVIDER: '', REHEARSAL_API_KEY: '', REHEARSAL_MODEL: '' })
  child = spawn(process.execPath, ['server.js'], { env, stdio: ['ignore', 'pipe', 'ignore'] })
  let out = ''
  child.stdout.on('data', (c) => (out = (out + c).slice(-3000)))
  for (let i = 0; i < 150; i++) {
    if (out.includes('预演 http://localhost:' + env.PORT + '/')) return
    assert.equal(child.exitCode, null, 'test server unavailable')
    await delay(100)
  }
  throw Error('startup timed out')
}
async function stop() {
  if (child && child.exitCode === null && child.signalCode === null) {
    const exit = once(child, 'exit')
    child.kill('SIGTERM')
    await exit
  }
}
async function check(input) {
  const r = await browser(input)
  assert.equal(r.status, 201, input.op + ' ' + (r.error || 'failed'))
  return r
}
async function verify() {
  await start(live)
  assert.equal((await check({ op: 'init' })).configured, live)
  let r = await check({
    op: 'create',
    mode: live ? 'live' : 'offline',
    text: '我和主管、人事一起谈加薪，负责的新项目提前三周交付。私密：不公开的备注。',
  })
  const id = r.id
  const send = async (text, branch = 0, before) =>
    (r = await check({ op: 'turn', id, branch, before, text, revision: r.revision }))
  await send('主管，评审需要提供哪些交付证据？')
  await send('我希望直接调薪。')
  await send('建议把项目交付和职责变更一并复核。', 0, 1)
  const pair = { op: 'compare', id, a: 0, b: 1 }
  const initial = await check(pair)
  assert.equal(initial.round, 2)
  const note = { op: 'insight', id, branch: 1, revision: r.revision }
  const original = live ? await check(note) : undefined
  const { branches } = r
  await stop()
  await start(false)
  assert.equal((await check({ op: 'init' })).configured, false)
  const history = await check({ op: 'history' })
  assert.equal(history.rooms[0].reviews.length, live ? 2 : 1)
  await stranger({ op: 'init' })
  assert.equal((await stranger({ op: 'history' })).rooms.length, 0)
  assert.equal((await stranger({ op: 'get', id })).status, 403)
  assert.deepEqual((await check({ op: 'get', id })).branches, branches)
  assert.deepEqual(await check(pair), initial)
  if (live) assert.deepEqual(await check(note), original)
  console.log(
    'PASS restart without provider: full room, shared prefix, previous analysis and owner isolation',
  )
  await stop()
  await start(live)
  await check({ op: 'init' })
  await send('可以先定周四的评审时间吗？', 1)
  assert.equal(r.branches[1].turns.length, 3)
  assert.deepEqual(r.branches[0], branches[0])
  assert.deepEqual(
    await check({ op: 'replay', id, branch: 0, through: 2, other: 1, otherThrough: 2 }),
    initial,
  )
  if (live) assert.deepEqual(await check({ op: 'replay', id, branch: 1, through: 2 }), original)
  await stop()
  await start(false)
  await check({ op: 'init' })
  assert.deepEqual((await check({ op: 'get', id })).branches, r.branches)
  console.log(
    'PASS continued branch after restart; sibling and old reviews unchanged at next restart',
    live ? 'live' : 'offline',
  )
}
verify()
  .finally(stop)
  .catch((e) => {
    console.error(e.name, e.message.slice(0, 120))
    process.exitCode = 1
  })
