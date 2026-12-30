// Use the packaged Elpis entry scanner, Vue plugin, aliases and production template writer.
// Only build our own entry. No dev proxy, HMR port or framework dashboard.
const path = require('node:path'),
  fs = require('node:fs')
const dir = path.join(path.dirname(require.resolve('@fsiaonma/elpis')), 'app/vite/config')
const { baseConfig, allEntries } = require(path.join(dir, 'vite.base.js'))
const prod = require(path.join(dir, 'vite.prod.js'))
for (const key of Object.keys(allEntries)) if (key !== 'entry.room') delete allEntries[key]
const { build, mergeConfig } = require('vite')
async function main() {
  await build(mergeConfig(baseConfig, prod))
  const tpl = 'app/public/dist/entry.room.tpl'
  for (const file of ['icon.svg', 'touch.png', 'favicon.png']) {
    fs.copyFileSync(path.join('website/public', file), path.join('app/public/dist/prod', file))
  }
  const html = fs
    .readFileSync(tpl, 'utf8')
    .replace('<html class="dark">', '<html lang="zh-CN">')
    .replace('<head>', '<head><meta name="viewport" content="width=device-width, initial-scale=1">')
    .replace(
      /<link href="\/static\/logo.png".*?>/,
      '<link rel="icon" href="/dist/prod/favicon.png" sizes="32x32"><link rel="icon" type="image/svg+xml" sizes="any" href="/dist/prod/icon.svg"><link rel="apple-touch-icon" href="/dist/prod/touch.png">',
    )
  fs.writeFileSync(tpl, html)
}
main().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
