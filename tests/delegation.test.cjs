const assert = require('node:assert/strict')
const test = require('node:test')
const { current, accessFor, teamSkill } = require('../dist/modules/room/runtime')
const { withProgress } = require('../dist/modules/room/progress')

test('only registered parent/child pairs can act inside this request', () => {
  const ctl = new AbortController()
  const access = accessFor('reviewer')
  const action = { type: 'delegate', parent: 'reviewer', agent: 'proxy' }
  assert.equal(access.authorize(action), false)
  current.run({ agent: 'proxy', signal: ctl.signal }, () => {
    assert.equal(access.authorize(action), true)
    assert.equal(access.authorize({ ...action, parent: 'guest' }), false)
    assert.equal(access.authorize({ ...action, agent: 'guest' }), false)
    assert.equal(access.authorize({ type: 'skill', agent: 'proxy', name: 'seat-context' }), true)
    assert.equal(access.authorize({ type: 'skill', agent: 'proxy', name: 'project-path' }), false)
    assert.equal(access.authorize({ type: 'tool', agent: 'proxy', name: 'invoke_agent' }), false)
    assert.equal(access.authorize({ type: 'run', agent: 'proxy' }), false)
    ctl.abort()
    assert.equal(access.authorize(action), false)
  })
})

test('a staged path can be taken only once by the assigned coordinator', async () => {
  let count = 0
  const pending = new Map([
    [
      1,
      async () => {
        count++
      },
    ],
  ])
  const projection = teamSkill('proxy')
  const execute = (input, agentName = 'proxy') => projection.execute(input, { agentName })
  await current.run(
    { agent: 'proxy', signal: new AbortController().signal, mission: {}, view: {}, pending },
    async () => {
      await assert.rejects(execute({ slot: 1 }, 'director'), /denied/)
      await assert.rejects(execute({ slot: 2 }), /denied/)
      await assert.rejects(execute({ slot: 1, seat: 'right' }), /denied/)
      assert.deepEqual(await execute({ slot: 1 }), { ready: true })
      await assert.rejects(execute({ slot: 1 }), /denied/)
      assert.equal(count, 1)
    },
  )
})

test('only successful skills increment progress, no model content, child names or trace IDs leave the server', async () => {
  const phases = []
  const stream = withProgress(
    {
      invokeDelegatedAgent() {
        throw Error('unused')
      },
      async *streamRun() {
        yield { event: 'delta', data: { content: 'private' } }
        for (const data of [
          { type: 'skill', name: 'seat-context' },
          { type: 'delegation', status: 'running', agent: 'director', childRunId: 'internal' },
          { type: 'skill', name: 'seat-context', agent: 'left' },
          { type: 'skill', name: 'project-path', error: { message: 'private' } },
          { type: 'skill', name: 'project-path', result: { ready: true } },
        ])
          yield { event: 'step', data }
        yield { event: 'done', data: { output: 'failed' } }
      },
    },
    (p) => phases.push(p),
  )
  assert.equal((await stream.run('proxy', 'rehearse')).output, 'failed')
  assert.deepEqual(phases, ['生成策略中', '三路推演中', '已推演 1/3'])
})
