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
    locale: 'zh-CN',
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
  await shot('home')
  for (const h of await $('link[rel*=icon]').evaluateAll((links) => links.map((l) => l.href)))
    assert.equal((await page.request.get(h)).status(), 200)
  await $('.tabs button').last().click()
  await page.waitForFunction(() => document.querySelector('figure img')?.naturalWidth > 0)
  await $('.locale').click()
  assert.equal(await $('html').getAttribute('lang'), 'en')
  await $('.actions a').first().click()
  await $('.choices').waitFor()
  assert.equal(await $('html').getAttribute('lang'), 'en')
  await $('.locale').click()
  await shot('demo')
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
  await $('.lesson a').click()
  await $('#start').waitFor()
  assert.equal(new URL(page.url()).hash, '#start')
  assert.deepEqual(errors, [])
  console.log('PASS', url, width, 'home, favicon, language, A/B, transcript, controls, guide')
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
