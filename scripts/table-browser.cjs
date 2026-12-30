const { chromium } = require('playwright-core')
const assert = require('node:assert/strict')
const path = require('node:path')
async function run() {
  const port = process.env.PORT
  assert.ok(port && port !== '8042' && process.env.REHEARSAL_TEST, 'Use the isolated rehearsal server')
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    downloadsPath: path.resolve('.test'),
    args: ['--disable-background-networking'],
  })
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 930 }, locale: 'zh-CN' })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.name))
    const click = (name) => page.getByRole('button', { name, exact: true }).click()
    const shot = async (label) => page.screenshot({ path: 'docs/screenshots/live-table-' + label + '.png' })
    const wait = async (selector) => {
      const outcome = page.locator(selector + ', .error').first()
      await outcome.waitFor({ timeout: 210000 })
      if (await page.locator('.error').count())
        throw new Error(await page.locator('.error').first().innerText())
    }
    await page.goto('http://localhost:' + port + '/view/room?new=1')
    await page.getByRole('button', { name: '真实模型', exact: true }).waitFor()
    await click('谈加薪')
    await wait('.seats')
    console.log('Live scene ready')
    await click('添加角色')
    await page.getByLabel('角色', { exact: true }).fill('财务伙伴')
    await page.getByLabel('姓名', { exact: true }).fill('陆宁')
    await page.getByLabel('独立立场').fill('关注年度固定成本与审批依据')
    await click('加入圆桌')
    await wait('.seat.p1')
    await page.locator('.seat.left').click()
    await page.locator('.seat.right').click()
    await page
      .getByLabel('你的发言')
      .fill('请财务先说预算怎么核算，主管和人事再分别回应，项目交付能否作为调薪依据？')
    await shot('seated')
    await click('发言')
    await wait('.speechBubble[data-speaker=p1]')
    console.log('Finance preview arrived')
    await shot('first')
    const first = await page.locator('.speechBubble[data-speaker=p1] .words').innerText()
    await wait('.speechBubble[data-speaker=left]')
    console.log('Second preview arrived')
    const second = await page.locator('.speechBubble[data-speaker=left] .words').innerText()
    await wait('.stage[data-round="2"]')
    await click('对话记录')
    const lines = page.locator('[data-line] > p')
    const words = await lines.allInnerTexts()
    assert.deepEqual(words.slice(0, 2), [first, second])
    assert.equal(new Set(words).size, 3)
    await page.reload()
    await wait('.stage[data-round="2"]')
    await click('对话记录')
    await wait('.line.right[data-line]')
    assert.deepEqual(await lines.allInnerTexts(), words)
    await click('回到圆桌')
    await shot('restored')
    assert.deepEqual(errors, [])
    console.log('PASS live three speakers streamed in turn and restored')
  } finally {
    await browser.close()
  }
}
run().catch((e) => {
  console.error(e.message.slice(0, 275))
  process.exitCode = 1
})
