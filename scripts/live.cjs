// Explicitly opt in with npm run verify:live. Synthetic data only. Never print a provider payload.
process.env._ENV = 'local'
process.env.REHEARSAL_TEST = '1'
const assert = require('node:assert/strict')
const { jobStart, LangGraphOrchestratorService, TraceService } = require('@fsiaonma/elpis')
const { runner, current, modelConfig } = require('../dist/modules/room/runtime')
const { create, advance, project, explore, insight, compareWithAI } = require('../dist/modules/room/core')
const marker = '蓝帆预演' + Date.now(),
  secret = '虚构私密信息' + Date.now()
const stats = { calls: {}, tokens: 0, models: new Set() }
const native = global.fetch
const checkPrivate = (value) => assert.ok(!JSON.stringify(value).includes(secret))
async function verify(ctx) {
  const config = modelConfig()
  assert.ok(config?.deepseek || config?.zhipu, 'Select DeepSeek or GLM for this test')
  const traces = ctx.get(TraceService)
  const graph = ctx.get(LangGraphOrchestratorService)
  const ids = new Set()
  const edges = new Set()
  let rootTokens = 0
  function collect(parent, steps) {
    for (const step of steps) {
      if (step.type !== 'delegation') continue
      assert.equal(step.status, 'done')
      edges.add(parent + '→' + step.agent)
      ids.add(step.childRunId)
      collect(step.agent, step.steps)
    }
  }
  const live = (repairs = 1) =>
    runner(
      {
        invokeDelegatedAgent: graph.invokeDelegatedAgent.bind(graph),
        async run(...args) {
          const r = await graph.run(...args)
          rootTokens += r.usage?.totalTokens ?? 0
          ids.add(r.runId)
          collect(args[0], r.steps)
          return r
        },
      },
      'live',
      ctx.signal,
      repairs,
    )
  global.fetch = async (url, opt) => {
    const call = current.getStore()
    assert.ok(call?.view)
    assert.equal(url.origin, new URL(config.base).origin)
    checkPrivate(opt.body)
    const v = JSON.parse(JSON.parse(opt.body).messages[1].content)
    if (['proxy', 'director', 'reviewer'].includes(call.agent))
      assert.ok(!v.self && !v.inbox?.length && !v.clue && !v.memory?.length)
    if (v.self && v.phase === 'private') assert.ok(v.options)
    const start = Date.now()
    const response = await native(url, opt)
    if (!response.ok) {
      console.log('HTTP', response.status)
      return response
    }
    const result = await response.clone().json()
    assert.ok(result.usage?.total_tokens > 0 && result.choices[0].message.content)
    stats.models.add(result.model)
    stats.tokens += result.usage.total_tokens
    stats.calls[call.agent] = (stats.calls[call.agent] || 0) + 1
    console.log(
      call.agent,
      call.agent === 'guest' ? 'decision' : v.phase || v.task || v.action || 'setup',
      Date.now() - start,
      'ms',
      result.choices[0].finish_reason,
      call.repair ? 'repair' : 'ok',
    )
    return response
  }
  try {
    let room = await create(
      marker +
        '。我和社区剧场的场务主管、灯光师商量怎样安排首演。周五晚上只有90分钟可以彩排，合唱团需要走台，灯光师还没调完追光。私密：' +
        secret,
      'live',
      live(),
    )
    assert.equal(room.scene.type, 'other')
    const run = async (cmd) => {
      const previous = structuredClone(room)
      const send = () => advance(room, { branch: 0, ...cmd }, live())
      try {
        room = await send()
      } catch (error) {
        if (error.message !== 'format') throw error
        // Exercise the same explicit Retry action available in the UI, once.
        // Keep failed attempts in the trace and billing assertions.
        assert.deepEqual(room, previous)
        console.log('Uncommitted format error, retrying the same turn once')
        room = await send()
      }
    }
    await run({ observe: true })
    assert.ok(room.branches[0].turns[0].caucus)
    await run({ observe: true })
    assert.equal(room.branches[0].turns[1].events[0].kind, 'offer')
    await run({
      text: '请两位分别说一下各自掌握的现场限制、具体时间和可调整条件。预算紧，能请负责人来拍板吗？',
    })
    await run({ text: '我建议先给合唱团37分钟走台，再交给灯光师，其余时间可以怎么分配？' })
    // The director may route the budget question to the decision-maker first.
    // Ask the participants directly if neither has volunteered a public clue.
    if (!project(room).branches[0].world.clues.length) {
      console.log('Follow-up on public constraints')
      await run({
        text: '场务主管和灯光师，请两位分别说一条你们已知、可以公开的现场限制或流程条件，哪些会影响走台时间？',
      })
    }
    const publicData = project(room)
    const path = publicData.branches[0]
    assert.ok(path.world.guest && path.world.shifts.some((s) => s.code === 'update'))
    assert.ok(path.world.clues.length, 'expected a clue to be made public')
    assert.ok(path.turns.some((t) => t.events.some((e) => e.by === 'guest')))
    checkPrivate(publicData)
    assert.doesNotMatch(
      JSON.stringify(publicData),
      /"(goal|limit|flex|memory|notes|inbox|caucus|counter|setting)":/,
    )
    const batch = await explore(room, { branch: 0, from: 2 }, live(3))
    const children = batch.branches.slice(1)
    assert.equal(new Set(children.map((b) => b.turns[2].events[0].text)).size, 3)
    assert.ok(children.every((b) => b.turns.length === 4))
    const note = await insight(batch, 0, live())
    assert.ok(path.graph.find((n) => n.id === note.focus))
    const review = await compareWithAI(batch, 1, 2, live())
    assert.equal(review.round, 3)
    for (const edge of [
      'director→left',
      'director→right',
      'director→guest',
      'proxy→director',
      'reviewer→proxy',
    ])
      assert.ok(edges.has(edge), edge)
    let tokensInTrace = 0
    for (const id of ids) {
      await traces.flush(id)
      const saved = await traces.load(id)
      assert.equal(saved.input, 'rehearse')
      for (const step of saved.steps)
        if (step.type === 'plan' && step.usage) tokensInTrace += step.usage.totalTokens
      const trace = JSON.stringify(saved)
      for (const s of [marker, secret, room.scene.left.limit, room.scene.right.goal, modelConfig().key])
        assert.ok(!trace.includes(s))
    }
    assert.equal(tokensInTrace, stats.tokens)
    assert.equal(rootTokens, stats.tokens)
    for (const agent of ['author', 'director', 'left', 'right', 'guest', 'proxy', 'reviewer'])
      assert.ok(stats.calls[agent])
    console.log(
      'PASS',
      JSON.stringify({
        ...stats,
        models: [...stats.models],
        clues: path.world.clues.length,
        verifiedTraces: ids.size,
        edges: [...edges],
        tokensInTrace,
      }),
    )
  } finally {
    global.fetch = native
  }
}
jobStart('verify', { input: verify, timeoutMs: 480000 }).catch((e) => {
  console.error(e.name, e.message.slice(0, 150))
  process.exitCode = 1
})
