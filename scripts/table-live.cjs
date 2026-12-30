const { strict: assert } = require('node:assert')
const client = require('./client.cjs')()
const { setTimeout: delay } = require('node:timers/promises')
async function request(body) {
  for (let i = 0; i < 3; i++) {
    const r = await client(body)
    console.log(body.op, r.status, r.error || 'ok')
    if (r.error === 'limited' && i < 2) {
      await delay(35000 * (i + 1))
      continue
    }
    assert.equal(r.status, 201)
    return r
  }
}
async function run() {
  const init = await request({ op: 'init' })
  assert.ok(init.configured)
  console.log(init.label)
  const room = await request({
    op: 'create',
    mode: 'live',
    text: '我明天和直属主管、HR谈加薪，目标是30%，团队预算紧。我负责了一个新项目。',
  })
  const id = room.id
  const r = await request({
    op: 'invite',
    id,
    branch: 0,
    revision: 0,
    invite: { name: '陆宁', role: '财务伙伴', focus: '关注全年固定成本和评审依据' },
  })
  assert.equal(r.branches[0].world.members.length, 1)
  const addressed = ['p1', 'left', 'right']
  const answer = await request({
    op: 'turn',
    id,
    branch: 0,
    revision: r.revision,
    address: addressed,
    text: '请财务先说预算怎么核算，主管和人事再分别回应，项目交付能否作为调薪依据？',
  })
  const lines = answer.branches[0].turns.at(-1).events
  assert.deepEqual(
    lines.map((x) => x.by),
    ['me', ...addressed],
  )
  assert.equal(new Set(lines.map((x) => x.text)).size, 4)
  assert.deepEqual((await request({ op: 'get', id })).branches, answer.branches)
  console.log('PASS three independent speakers, one turn, restored')
}
run().catch((e) => {
  console.error(e.message.slice(0, 150))
  process.exitCode = 1
})
