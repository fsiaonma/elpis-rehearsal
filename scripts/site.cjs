const { chromium } = require('playwright-core')
const assert = require('node:assert/strict')
const { mkdirSync } = require('node:fs')
const { createServer } = require('node:http')
const { readFile } = require('node:fs/promises')
const { extname } = require('node:path')
const { once } = require('node:events')
const root = '/elpis-rehearsal/'
const types = {
  '.js': 'text/javascript',
  '.html': 'text/html',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
}
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname
  const file = path.slice(root.length) + (path.endsWith('/') ? 'index.html' : '')
  try {
    if (!path.startsWith(root) || !types[extname(file)]) throw Error()
    const data = await readFile('dist-site/' + file)
    res.writeHead(200, { 'content-type': types[extname(file)] })
    res.end(data)
  } catch {
    res.writeHead(404).end()
  }
})
async function test(browser, url, width) {
  const desktop = width > 900
  const page = await browser.newPage({
    viewport: { width, height: desktop ? 840 : 844 },
    reducedMotion: 'reduce',
    locale: 'en-US',
  })
  const errors = []
  page.setDefaultTimeout(9000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('response', (res) => {
    if (res.status() >= 400) errors.push(res.url())
  })
  page.on('request', (req) => {
    if (req.method() !== 'GET' || req.url().includes('/api/') || new URL(req.url()).origin !== new URL(url).origin)
      errors.push(req.url())
  })
  const $ = (s) => page.locator(s)
  const shot = async (name) => {
    await $('.speechBubble').waitFor()
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    assert.equal(await $('.seat').count(), 3)
    await page.screenshot({ path: '.test/site/' + name + width + '.png', animations: 'disabled' })
  }
  await page.goto(url)
  const zh = $('.locale [lang=zh-CN]')
  const english = $('.locale [lang=en]')
  assert.equal(await $('html').getAttribute('lang'), 'zh-CN')
  assert.equal(await zh.getAttribute('aria-pressed'), 'true')
  await shot('home')
  assert.match(await $('.brand').innerText(), /预演\s*Elpis Rehearsal/)
  assert.match(await $('.hero h1').innerText(), /预演\s*和 AI 练习谈判/)
  assert.match(await page.title(), /预演.*谈判/)
  assert.ok(await $('.hero h1').evaluate((el) => el.scrollWidth <= el.clientWidth))

  assert.equal(await $('nav a').nth(2).innerText(), '使用示例')
  assert.equal(await $('nav a').nth(3).getAttribute('href'), 'https://fsiaonma.github.io/elpis/')
  assert.match(await $('.start>div>a').first().getAttribute('href'), /README.zh-CN.md#模式与隐私/)

  for (const h of await $('link[rel*=icon]').evaluateAll((links) => links.map((l) => l.href)))
    assert.equal((await page.request.get(h)).status(), 200)
  await $('.tabs button').last().click()
  await page.waitForFunction(() => document.querySelector('figure img')?.naturalWidth > 0)
  await english.click()
  assert.equal(await english.getAttribute('aria-pressed'), 'true')
  assert.equal(await $('.mySeat').innerText(), 'Me')
  assert.match(await $('.seat').first().innerText(), /Manager/)
  assert.doesNotMatch(await $('main').innerText(), /\p{Script=Han}/u)
  await shot('home-en')
  assert.equal(await $('html').getAttribute('lang'), 'en')
  assert.match(await $('.start>div>a').first().getAttribute('href'), /#models-and-privacy/)
  assert.match(await $('.hero h1').innerText(), /Negotiate with AI/)
  assert.ok(await $('.hero h1').evaluate((el) => el.scrollWidth <= el.clientWidth))
  await $('nav a').nth(2).click()

  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const wait = (selector) => $(selector).first().waitFor()
  const round = (n) => wait('.stage[data-round="' + n + '"]')
  const capture = async (name) => {
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    await page.screenshot({ path: '.test/site/' + name + width + '.png', animations: 'disabled' })
  }
  const inEnglish = async () => {
    assert.doesNotMatch(await $('main').innerText(), /\p{Script=Han}/u)
    if (await $('.overlay').count()) assert.doesNotMatch(await $('.overlay').innerText(), /\p{Script=Han}/u)
  }
  try {
    await wait('.samples button:enabled')
    assert.equal(await $('html').getAttribute('lang'), 'en')
    await inEnglish()
    await capture('lobby-en')
    await click('Pay raise')
    await round(0)
    await inEnglish()
    await capture('table-en')
    const input = $('.editor textarea')
    await input.fill('Can we schedule a job-level review?')
    await zh.click()
    assert.equal(await input.inputValue(), 'Can we schedule a job-level review?')
    assert.match(await $('.words').innerText(), /薪资/)
    await english.click()
    await $('.seat.right').click()
    await click('Send')
    await round(1)
    assert.match(await $('.transcript').innerText(), /Promotions and raises/)
    await inEnglish()
    await click('Add participant')
    await click('Invite the decision maker')
    await round(2)
    await wait('.seat.guest')
    await click('Add participant')
    await page.getByLabel('Role', { exact: true }).fill('Finance')
    await page.getByLabel('Name', { exact: true }).fill('Kai')
    await click('Join table')
    await round(3)
    await wait('.seat.p1')
    await click('Clear selection')
    await input.fill('Could we review a 20% raise?')
    await click('Ask everyone')
    await round(4)
    await inEnglish()
    await capture('full-en')
    await click('Topics and terms')
    await inEnglish()
    await click('Close topics')
    await click('Explore')
    await inEnglish()
    await click('Close')
    await click('Causal review')
    await wait('.coach button')
    await capture('cause-en')
    await inEnglish()
    await click('Close')
    await zh.click()
    await capture('table')
    await click('对话记录')
    await wait('.logbook')
    await click('回到圆桌')
    await $('.line.me button').last().click()
    await input.fill('我想先讨论晋升。')
    await click('开新分支')
    await round(4)
    await wait('.pathButton:has-text("B")')
    await page.reload()
    await round(4)
    await click('路径与轮次')
    assert.equal(await $('.paths button').count(), 2)
    await click('对比复盘')
    await wait('.comparison')
    assert.match(await $('.reviewHead').innerText(), /第 4 轮/)
    await click('关闭')
    await click('平行推演')
    await page.getByLabel('推演起点').selectOption('0')
    await click('推演三条路径')
    await wait('.compareBar')
    assert.equal(await $('.cards section').count(), 3)
    await capture('paths')
    await click('接管路径 C')
    await english.click()
    await inEnglish()
    await click('Paths and rounds')
    await click('Explore paths')
    await inEnglish()
    await click('Compare')
    await wait('.comparison')
    await inEnglish()
    await click('Close')
    await zh.click()
    await round(2)
    await click('新排练')
    await wait('.samples button:enabled')
    await capture('lobby')
    await click('历史排练')
    await $('.titles button').first().click()
    assert.equal(await $('.route').count(), 5)
    await $('.report').first().click()
    await wait('.savedReview')
    await wait('.comparison')
    await click('关闭')
    await click('新排练')
    for (const sample of ['客户续约', '延期上线']) {
      await click(sample)
      await round(0)
      await english.click()
      await inEnglish()
      await click('Listen once')
      await round(1)
      await click('Listen once')
      await round(2)
      await inEnglish()
      await zh.click()
      await click('新排练')
    }
    await $('.lobby textarea').fill('我想讨论下个月的排班和假期。')
    await click('进入排练室')
    await round(0)
    await click('暂停')
    await click('继续')
    await input.fill('今天就到这里')
    await click('发言')
    await round(1)
    await wait('.notice')
    await $('.brand').click()
    await wait('.hero')
    assert.equal(await $('html').getAttribute('lang'), 'zh-CN')
  } catch (e) {
    console.error('Failed at', width, errors, (await $('body').innerText()).slice(-650))
    await page.screenshot({ path: '.test/site/fail.png' })
    throw e
  }
  assert.deepEqual(errors, [])
  console.log(
    'PASS',
    url,
    width,
    'shared lobby, language, invitation, turn, review, rewrite, restore, explore, history, samples',
  )
  await page.close()
}
async function run() {
  mkdirSync('.test/site', { recursive: true })
  let url = process.env.SITE_URL
  if (!url) {
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    url = 'http://127.0.0.1:' + server.address().port + root
  }
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  try {
    for (const width of [1440, 390, 320]) await test(browser, url, width)
  } finally {
    await browser.close()
  }
}
run()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => server.close())
