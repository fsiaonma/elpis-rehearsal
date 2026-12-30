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
    if (req.url().includes('/api/')) errors.push(req.url())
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
  await $('.choices').waitFor()
  assert.equal(await $('html').getAttribute('lang'), 'en')
  assert.doesNotMatch(await $('main').innerText(), /\p{Script=Han}/u)
  await shot('demo-en')
  await $('.choices button').last().click()
  const followUp = 'Can we schedule a job-level review?'
  await $('textarea').fill(followUp)
  await $('select').selectOption('right')
  await $('textarea').press('Enter')
  await $('blockquote').nth(1).waitFor()
  assert.equal(await $('blockquote').last().innerText(), followUp)
  assert.match(await $('.words').innerText(), /Promotions and raises/)
  await $('textarea').fill('I can lead the next project.')
  await zh.click()
  assert.match(await $('.words').innerText(), /晋升和调薪/)
  assert.equal(await $('blockquote').last().innerText(), followUp)
  assert.equal(await $('textarea').inputValue(), 'I can lead the next project.')
  assert.equal(await $('select').inputValue(), 'right')
  assert.equal(await $('.mySeat').innerText(), '我')
  await english.click()
  await $('select').selectOption('')
  await $('button[type=submit]').click()
  await $('blockquote').nth(2).waitFor()
  assert.doesNotMatch(await $('main').innerText(), /\p{Script=Han}/u)
  assert.match(await $('.words').innerText(), /project to lead/)
  await $('.reset').click()
  await $('.choices button').first().click()
  await zh.click()
  await shot('demo')
  assert.match(await $('.brand').innerText(), /预演/)
  assert.match(await page.title(), /预演.*加薪谈判/)
  const first = await $('blockquote').innerText()
  await $('.choices button').last().click()
  assert.notEqual(await $('blockquote').innerText(), first)
  await $('.statement').last().click()
  assert.equal(
    await $('.words').innerText(),
    await $('.statement')
      .last()
      .evaluate((b) => b.lastChild.textContent.trim()),
  )
  await $('.seat').first().click()
  assert.equal(await $('.speechBubble').getAttribute('data-speaker'), 'left')
  await $('.toggle').click()
  assert.equal(await $('.toggle').getAttribute('aria-label'), '播放')
  const field = $('textarea')
  const send = $('button[type=submit]')
  if (!desktop) {
    await $('.jump').click()
    assert.ok(await field.evaluate((el) => el === document.activeElement))
  }
  assert.ok(await send.isDisabled())
  const draft = '能先安排职级复核吗？'
  await field.fill(draft)
  await $('select').selectOption('right')
  await field.press('Shift+Enter')
  assert.equal(await $('blockquote').count(), 1)
  await field.press('Enter')
  await $('blockquote').nth(1).waitFor()
  assert.equal(await $('blockquote').last().innerText(), draft)
  assert.equal(await $('.statement').count(), 4)
  assert.equal(await $('.speechBubble').getAttribute('data-speaker'), 'right')
  assert.match(await $('.words').innerText(), /晋升和调薪/)
  await field.fill('今天能答复吗？')
  await $('.choices button').first().click()
  assert.equal(await $('blockquote').count(), 1)
  assert.equal(await field.inputValue(), '')
  await $('.choices button').last().click()
  assert.equal(await field.inputValue(), '今天能答复吗？')
  await $('select').selectOption('')
  await send.click()
  await $('blockquote').nth(2).waitFor()
  assert.equal(await $('.statement').count(), 7)
  await $('.composer').scrollIntoViewIfNeeded()
  await shot('conversation')
  await $('.statement').nth(3).click()
  assert.match(await $('.words').innerText(), /晋升和调薪/)
  await field.fill('结束谈判')
  await send.click()
  await $('.finished button').click()
  assert.equal(await $('blockquote').count(), 1)
  await $('.lesson a').click()
  await $('#start').waitFor()
  assert.equal(new URL(page.url()).hash, '#start')
  assert.deepEqual(errors, [])
  console.log('PASS', url, width, 'home, favicon, language, A/B, offline chat, transcript, controls, guide')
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
