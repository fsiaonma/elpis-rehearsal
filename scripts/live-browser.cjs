const { chromium } = require('playwright-core')
const assert = require('node:assert/strict')
const path = require('node:path')
const base = 'http://localhost:' + (process.env.PORT || 8042)
async function run(browser, mobile) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 930 },
    isMobile: mobile,
    hasTouch: mobile,
    locale: 'zh-CN',
  })
  page.setDefaultTimeout(12000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.name))
  const timeline = () => click('路径与轮次')
  const activePath = async () =>
    await page
      .locator('.paths button')
      .evaluateAll((buttons) => buttons.findIndex((button) => button.classList.contains('chosen')).toString())
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const call = async (op, act) => {
    const start = Date.now()
    const response = page.waitForResponse(
      (r) => r.url().endsWith('/api/rehearsal') && r.request().postDataJSON()?.op === op,
      { timeout: 160000 },
    )
    await act()
    const res = await response
    const streamed = res.headers()['content-type']?.includes('application/x-ndjson')
    const frames = streamed
      ? (await res.text())
          .trim()
          .split('\n')
          .map((line) => JSON.parse(line))
      : []
    const last = frames.pop()
    const data = streamed ? (last.data ?? last) : await res.json()
    for (const frame of frames) assert.deepEqual(Object.keys(frame), ['phase'])
    if (op === 'explore' && !data.error)
      assert.deepEqual(
        frames.map((f) => f.phase),
        ['生成策略中', '三路推演中', '已推演 1/3', '已推演 2/3', '已推演 3/3'],
      )
    if (op === 'insight' && !data.error) assert.ok(frames.some((f) => f.phase === '拟写中'))
    console.log(mobile ? 'mobile' : 'desktop', op, Date.now() - start, res.status(), data.error || '')
    assert.ok(res.ok() && !data.error && data.success !== false)
    if (data.branches) {
      assert.equal(data.mode, 'live')
      assert.doesNotMatch(
        JSON.stringify(data),
        /"(goal|limit|flex|setting|inbox|memory|notes|caucus|counter)":/,
      )
    }
    return data
  }
  const shot = async (name) => {
    await page.waitForTimeout(350)
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
    await page.screenshot({
      path: 'docs/screenshots/live-' + (mobile ? 'mobile-' : 'desktop-') + name + '.png',
      animations: 'disabled',
    })
  }
  const init = await call('init', () => page.goto(base))
  assert.ok(['DeepSeek Flash', '智谱 GLM-4.5-Flash'].includes(init.label))
  await page.getByRole('button', { name: '真实模型', exact: true }).waitFor()
  await shot('home')
  const room = await call('create', () => click(mobile ? '客户续约' : '谈加薪'))
  await page.locator('.seats').waitFor()
  const input = page.getByLabel('你的发言')
  const post = async (text, button = '发言') => {
    await input.fill(text)
    return call('turn', () => click(button))
  }
  if (process.env.REHEARSAL_SMOKE === '1') {
    await shot('opening')
    const first = await call('observe', () => click('旁听一轮'))
    assert.equal(first.branches[0].turns.length, 1)
    const result = await post(
      mobile ? '付款周期和服务等级能分别谈谈吗？' : '我想申请涨薪 30%，能谈谈本次调薪的预算和审批条件吗？',
    )
    assert.equal(result.branches[0].turns.length, 2)
    await shot('conversation')
    const info = await call('insight', () => click('因果复盘'))
    await page.locator('.coach button').first().waitFor()
    assert.ok((await page.locator('.coach').innerText()).includes(info.summary))
    await shot('recap')
    await click('关闭')
    const restored = await call('get', () => page.reload())
    assert.deepEqual(restored.branches, result.branches)
    assert.deepEqual(errors, [])
    console.log('PASS live UI smoke')
    await page.close()
    return
  }
  if (mobile) {
    assert.doesNotMatch(JSON.stringify(room), /10\s*[%％]/)
    const a = await post('我可以直接降价 10%。')
    assert.equal(a.branches[0].conditions.offers[0].agreed, false)
    await click('重说')
    const b = await post('如果签两年，并将回款提前到季度初，我们可以谈折扣', '开新分支')
    assert.equal(b.branches.length, 2)
    assert.deepEqual(b.branches[0], a.branches[0])
    await timeline()
    const report = await call('compare', () => click('对比复盘'))
    assert.equal(report.round, 1)
    await page.locator('.comparison').waitFor()
    await shot('compare')
    await click('关闭')
  } else {
    const first = await call('observe', () => click('自动旁听'))
    assert.equal(first.branches[0].turns[0].kind, 'private')
    const second = await call('observe', async () => {})
    assert.equal(second.branches[0].turns[1].kind, 'publish')
    const third = await call('observe', async () => {})
    assert.ok(third.branches[0].world.guest)
    assert.equal(await page.locator('.line.me').count(), 0)
    const result = await post('主管和 HR，能分别说一下项目成果怎么认定、调薪预算有哪些限制吗？')
    const b = result.branches[0]
    assert.ok(b.world.shifts.some((s) => s.code === 'update'))
    assert.ok(b.world.clues.length)
    await shot('room')
  }
  const info = await call('insight', () => click('因果复盘'))
  await page.locator('.coach button').first().click()
  assert.ok((await page.locator('.coach').innerText()).includes(info.summary))
  await shot('cause')
  await page.locator('.coach button').last().click()
  assert.equal(await input.inputValue(), info.suggestion)
  await click('取消')
  await click('平行推演')
  await page.getByLabel('推演起点').selectOption('0')
  const batch = await call('explore', () => click('推演三条路径'))
  const children = batch.branches.slice(-3)
  assert.equal(new Set(children.map((b) => b.turns[0].events[0].text)).size, 3)
  assert.ok(children.every((b) => b.turns.length === 2))
  await page.locator('.compareBar').waitFor()
  await shot('worlds')
  if (!mobile) {
    await call('compare', () => click('比较两条'))
    await page.locator('.comparison').waitFor()
    await shot('compare')
    await click('关闭')
    await timeline()
    await click('推演图')
  }
  const idx = batch.branches.length - 1
  if (mobile) await page.locator('.jump button').last().click()
  await click('接管路径 ' + String.fromCharCode(65 + idx))
  const next = await post(
    mobile ? '我建议把夜间响应写到附件中。' : '可以先安排一次专项评审吗？我今天整理交付记录。',
  )
  assert.equal(next.branches[idx].turns.length, 3)
  const restored = await call('get', () => page.reload())
  assert.deepEqual(restored.branches, next.branches)
  await timeline()
  await page.locator('.paths').waitFor()
  assert.equal(await activePath(), String(idx))
  assert.deepEqual(errors, [])
  console.log('PASS', mobile ? 'mobile' : 'desktop', next.branches.length, 'paths')
  await page.close()
}
;(async () => {
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    downloadsPath: path.resolve('.test'),
    args: ['--disable-background-networking'],
  })
  try {
    for (const m of [false, true])
      if (!process.env.VIEW || process.env.VIEW === (m ? 'mobile' : 'desktop')) await run(browser, m)
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(
    e.message.slice(0, 220),
    e.stack
      .split('\n')
      .filter((l) => l.includes('live-browser.cjs'))
      .slice(-3),
  )
  process.exitCode = 1
})
