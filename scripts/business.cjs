// Independent criteria. No web listener, API key or outside network required.
process.env._ENV = 'local'
process.env.REHEARSAL_TEST = '1'
delete process.env.REHEARSAL_PROVIDER
const assert = require('node:assert/strict')
const fs = require('node:fs')
const {
  jobStart,
  LangGraphOrchestratorService,
  TraceService,
  queryCapability,
  observeCapabilityRun,
  runAssertions,
} = require('@fsiaonma/elpis')
const { runner } = require('../dist/modules/room/runtime')
const skill = require('../dist/skills/seat.skill').default
const { create, advance, explore, project, compare } = require('../dist/modules/room/core')
const marker = '澄海排练测试_' + Date.now()
const runs = []
async function verify(ctx) {
  const { bindings } = queryCapability('rehearsal.context', [skill.capability.definition], ctx, {
    expectedRevision: 'v1',
  })
  assert.equal(bindings[0].registration, 'registered')
  assert.deepEqual([...bindings[0].agents].sort(), [
    'author',
    'director',
    'guest',
    'left',
    'p1',
    'p2',
    'p3',
    'proxy',
    'reviewer',
    'right',
  ])
  await assert.rejects(skill.execute({ seat: 'right' }, { agentName: 'right' }))
  const graph = ctx.get(LangGraphOrchestratorService)
  const trees = []
  const observed = {
    invokeDelegatedAgent: graph.invokeDelegatedAgent.bind(graph),
    run: async (...args) => {
      const r = await graph.run(...args)
      runs.push(r.runId)
      trees.push(r)
      assert.ok(runAssertions(r, { stepsSucceeded: ['seat-context'] }).pass)
      assert.equal(
        r.steps.filter((s) => s.type === 'skill' && s.name === 'seat-context' && s.result?.ready).length,
        1,
      )
      return r
    },
  }
  const run = runner(observed, 'offline', ctx.signal)
  const a = await create(
    '我和客户谈续约。采购要求降价 30%，我最多接受 10%。技术负责人担心服务缩水。',
    'offline',
    run,
  )
  assert.doesNotMatch(JSON.stringify(project(a)), /10\s*%|goal|limit|memory|flex/)
  const b = await advance(a, { branch: 0, text: marker + '我方可以降价 10%。' }, run)
  const c = await advance(
    b,
    { branch: 0, before: 0, text: '如果签两年，并将回款提前到季度初，我们可以谈折扣' },
    run,
  )
  assert.equal(c.branches.length, 2)
  assert.ok(!JSON.stringify(c.branches[1]).includes(marker))
  assert.ok(!JSON.stringify(project(c)).includes(c.scene.right.limit))
  const review = compare(c, 0, 1)
  assert.deepEqual(
    review.sides.map((s) => [s.pending, s.agreed]),
    [
      [1, 0],
      [1, 0],
    ],
  )
  assert.notDeepEqual(...review.sides.map((s) => s.quotes.map((q) => q.by)))
  for (const s of review.sides)
    for (const q of s.quotes) {
      const source = c.branches[s.branch].turns[q.round - 1].events.find((e) => e.id === q.id)
      assert.equal(q.text, source.text)
    }
  const launch = await create('和两位合伙人讨论延期上线', 'offline', run)
  const trial = await advance(
    launch,
    { branch: 0, text: '先分批邀请 26 名老师试用，我们可以周三一起演练。' },
    run,
  )
  assert.notEqual(launch.scene.left.name, a.scene.left.name)
  assert.notDeepEqual(launch.scene.topics, a.scene.topics)
  assert.equal(trial.branches[0].turns[0].events.length, 3)
  console.log(
    'PASS registered agents, isolated role skill, branching, cited review, proposals, non-sales trial',
  )
  const salary = await create('和主管以及HR谈加薪', 'offline', run)
  const privateTalk = await advance(salary, { observe: true, branch: 0 }, run)
  const children = (r) => r.steps.filter((s) => s.type === 'delegation')
  assert.deepEqual(
    children(trees.at(-1)).map((s) => s.agent),
    ['left', 'right'],
  )
  assert.ok(privateTalk.branches[0].turns[0].caucus)
  assert.doesNotMatch(JSON.stringify(project(privateTalk)), /caucus|counter|inbox|bid/)
  const publish = await advance(privateTalk, { observe: true, branch: 0 }, run)
  // Deny a real delegation at the Elpis boundary. The original source must survive intact.
  const before = structuredClone(publish)
  let blocked = 0
  const restricted = runner(
    {
      ...observed,
      run: (agent, input, options) =>
        graph.run(agent, input, {
          ...options,
          access: {
            scope: options.access.scope,
            authorize(action) {
              if (action.type === 'delegate' && action.agent === 'director' && !blocked++) {
                return false
              }
              return options.access.authorize(action)
            },
          },
        }),
    },
    'offline',
    ctx.signal,
  )
  await assert.rejects(explore(publish, { branch: 0, from: 2 }, restricted), /denied/)
  assert.ok(blocked)
  assert.deepEqual(publish, before)
  const { withProgress } = require('../dist/modules/room/progress')
  const phases = []
  const streaming = runner(
    withProgress(graph, (p) => phases.push(p)),
    'offline',
    ctx.signal,
  )
  const streamedWorlds = await explore(publish, { branch: 0, from: 2 }, streaming)
  assert.deepEqual(phases, ['生成策略中', '三路推演中', '已推演 1/3', '已推演 2/3', '已推演 3/3'])
  const worlds = await explore(publish, { branch: 0, from: 2 }, run)
  assert.deepEqual(worlds, streamedWorlds)
  const root = trees.at(-1)
  assert.ok(runAssertions(root, { stepsSucceeded: ['project-path'] }).pass)
  const directors = children(root)
  assert.equal(directors.length, 6)
  assert.ok(directors.every((d) => d.agent === 'director' && d.status === 'done' && children(d).length > 0))
  assert.equal(new Set(directors.map((d) => d.childRunId)).size, 6)
  const tracesForBatch = ctx.get(TraceService)
  await tracesForBatch.flush(root.runId)
  const batchTrace = await tracesForBatch.load(root.runId)
  assert.equal(
    observeCapabilityRun(batchTrace, 'rehearsal.explore').attempts.filter((a) => a.status === 'succeeded')
      .length,
    3,
  )
  assert.equal(
    observeCapabilityRun(batchTrace, 'rehearsal.autonomy').attempts.filter((a) => a.status === 'succeeded')
      .length,
    6,
  )
  for (const d of directors) {
    for (const child of [d, ...children(d)]) {
      assert.equal(child.status, 'done')
      assert.ok(runAssertions(child, { stepsSucceeded: ['seat-context'] }).pass)
      runs.push(child.childRunId)
    }
  }
  console.log('PASS native Elpis proxy → 6 directors → seats, delegated Trace and capability stamps')
  // A real streaming parent aborts in the middle of delegated work.
  const ctl = new AbortController()
  const waiting = runner(
    withProgress(graph, (p) => {
      if (p === '回应中') ctl.abort()
    }),
    'offline',
    ctl.signal,
  )
  await assert.rejects(advance(publish, { branch: 0, observe: true }, waiting))
  assert.ok(ctl.signal.aborted)
  assert.deepEqual(publish, before)
  console.log('PASS denied child and cancelled stream preserve parent, batch and normal runs agree')
  const viewsOfWorlds = project(worlds).branches
  assert.equal(viewsOfWorlds.length, 4)
  assert.ok(viewsOfWorlds.slice(1).every((b) => b.turns.length === 4 && b.world.guest))
  assert.equal(viewsOfWorlds[0].turns.length, 2)
  assert.equal(compare(worlds, 1, 2).round, 3)
  for (const b of viewsOfWorlds) {
    const ids = new Set()
    for (const node of b.graph) {
      if (node.parent) assert.ok(ids.has(node.parent))
      ids.add(node.id)
    }
  }
  console.log('PASS private exchange, autonomous decisions, three concurrent projections, causal references')
  // Test the complete live adapter with synthetic protocol responses only.
  process.env.REHEARSAL_API_KEY = 'local-test-unused'
  process.env.REHEARSAL_MODEL = 'local-test'
  process.env.REHEARSAL_BASE_URL = 'http://127.0.0.1:1/v1'
  const realFetch = global.fetch,
    views = []
  let fault = 'bad'
  global.fetch = async (url, options) => {
    const { messages } = JSON.parse(options.body),
      view = JSON.parse(messages[1].content)
    views.push(view)
    if (fault === 'child-format' && view.self)
      return Response.json({ choices: [{ message: { content: '{}' } }] })
    if (fault === 'timeout')
      return new Promise((_, reject) =>
        options.signal.addEventListener('abort', () => reject(Error('timeout')), { once: true }),
      )
    if (view.action === 'explore') {
      assert.ok(!view.self && !view.inbox.length && !view.clue)
      return Response.json({
        choices: [
          {
            message: {
              content: JSON.stringify({
                evidence: '能核实工单服务记录吗？',
                trade: '如果付款提前两周，能否按两年签约？',
                boundary: '请财务总监明确审批流程。',
              }),
            },
          },
        ],
      })
    }
    if (view.phase === 'private' && view.self) {
      assert.ok(view.options)
      if (view.action === 'counter') assert.equal(view.inbox.at(-1).bid, 'trial')
      return Response.json({
        choices: [
          { message: { content: JSON.stringify({ choice: view.action === 'bid' ? 'trial' : 'review' }) } },
        ],
      })
    }
    if (view.self && view.self.name === view.world.guest?.name) {
      assert.equal(view.inbox.length, 0)
      return Response.json({
        choices: [
          {
            message: {
              content: JSON.stringify({
                kind: 'say',
                text: '需要一份采购文件。',
                memory: '复核清单',
                decision: 'request',
              }),
            },
          },
        ],
      })
    }
    const reply =
      fault === 'bad'
        ? 'wrong'
        : JSON.stringify(
            view.brief
              ? {
                  ...a.scene,
                  setting: (({ guest, clues, deadline, update, proposals }) => ({
                    guest,
                    clues,
                    deadline,
                    update,
                    proposals,
                  }))(require('../dist/modules/room/world').profile(a.scene)),
                }
              : !view.self
                ? { action: 'ask', speakers: ['right'] }
                : {
                    kind: 'ask',
                    text: '首周由谁值班？第' + view.events.length + '项',
                    memory: '跟进值班安排',
                  },
          )
    return Response.json({ choices: [{ message: { content: reply } }] })
  }
  try {
    const live = runner(observed, 'live', ctx.signal)
    await assert.rejects(create('续约', 'live', live), /format/)
    fault = 'ok'
    const room = await create('采购续约，我最多接受 10%。', 'live', live)
    const cmd = { branch: 0, text: marker + '服务保障如何安排？' }
    fault = 'timeout'
    const abort = AbortSignal.timeout(100)
    await assert.rejects(advance(room, cmd, runner(observed, 'live', abort)))
    assert.ok(abort.aborted)
    assert.equal(room.branches[0].turns.length, 0)
    fault = 'child-format'
    const previousCount = views.length
    const retryRun = runner(observed, 'live', ctx.signal, 3)
    await assert.rejects(advance(room, cmd, retryRun), /format/)
    assert.equal(views.length - previousCount, 3)
    assert.equal(retryRun.repairs, 2)
    assert.equal(room.branches[0].turns.length, 0)
    fault = 'ok'
    const result = await advance(room, cmd, live)
    assert.equal(result.branches[0].turns[0].events[1].by, 'right')
    assert.doesNotMatch(JSON.stringify(views), /10\s*%/)
    assert.ok(!JSON.stringify(views).includes(room.scene.left.goal))
    const meeting = await advance(room, { observe: true, branch: 0 }, live)
    const resumed = await advance(meeting, { observe: true, branch: 0 }, live)
    const batch = project(await explore(resumed, { branch: 0, from: 2 }, live))
    assert.equal(batch.branches.length, 4)
    assert.equal(batch.branches[3].world.decisions[0].step, 'request')
    assert.doesNotMatch(JSON.stringify(batch), /goal|inbox|counter|caucus|limit|memory|复核清单|10%/)
    console.log('PASS simulated provider protocol, malformed JSON, timeout, retry, context isolation')
  } finally {
    global.fetch = realFetch
  }
  const traces = ctx.get(TraceService)
  for (const run of runs) {
    const status = await traces.flush(run)
    assert.equal(status.persistence, 'saved')
    const trace = await traces.load(run)
    assert.ok(!JSON.stringify(trace).includes(marker))
    assert.equal(trace.input, 'rehearse')
  }
}
jobStart('verify', { input: verify, timeoutMs: 20000 })
  .then(() => {
    const files = fs.readdirSync('.test/trace', { recursive: true }).filter((f) => f.endsWith('.json'))
    assert.ok(files.length >= runs.length)
    for (const f of files) {
      const content = fs.readFileSync('.test/trace/' + f, 'utf8')
      assert.doesNotMatch(content, /澄海排练测试|回款提前|最多接受|季度初|首周由谁值班|local-test-unused/)
    }
    console.log('PASS checked persisted trace files for sensitive markers')
  })
  .catch((err) => {
    console.error(err)
    process.exitCode = 1
  })
