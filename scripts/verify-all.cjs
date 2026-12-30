const { spawn } = require('node:child_process')
const { once } = require('node:events')
const { mkdirSync } = require('node:fs')
const path = require('node:path')
const { setTimeout: delay } = require('node:timers/promises')
const assert = require('node:assert/strict')

const tmp = path.resolve('.test')
mkdirSync(tmp, { recursive: true })
const table = process.argv.includes('--table')
const online = table || process.argv.includes('--live-ui')
const env = {
  ...process.env,
  TMPDIR: tmp,
  PORT: process.env.REHEARSAL_TEST_PORT || '9042',
  REHEARSAL_TEST: '1',
  ...(online ? {} : { REHEARSAL_API_KEY: '', REHEARSAL_MODEL: '', REHEARSAL_PROVIDER: '' }),
}
async function execute(file, args) {
  const proc = spawn(file, args, { env, stdio: 'inherit' })
  const [code] = await once(proc, 'exit')
  if (code !== 0) throw Error(args.join(' ') + ' failed')
}

async function verify() {
  for (const task of online ? ['build'] : ['build', 'test', 'verify:business'])
    await execute('npm', ['run', task])
  await execute('node_modules/.bin/elpis', ['capability', 'snapshot', '--check'])
  // The application under test is disposable. Leave the user's 8042 session untouched.
  const server = spawn(process.execPath, ['server.js'], { env, stdio: ['ignore', 'pipe', 'inherit'] })
  let ready = false
  let output = ''
  server.stdout.on('data', (chunk) => {
    output += chunk
    if (output.includes('预演 http://localhost:' + env.PORT + '/')) ready = true
  })
  try {
    for (let n = 0; n < 150 && !ready; n++) {
      if (server.exitCode !== null) throw Error('Test server exited before listening on ' + env.PORT)
      await delay(100)
    }
    assert.ok(ready, 'Test server timed out')
    if (table) await execute(process.execPath, ['scripts/table-browser.cjs'])
    else
      for (const task of online ? ['verify:live-ui'] : ['verify:ui', 'verify:http'])
        await execute('npm', ['run', task])
    console.log('PASS full rehearsal workflow on ' + env.PORT)
  } finally {
    if (server.exitCode === null && server.signalCode === null) {
      const exited = once(server, 'exit')
      server.kill('SIGTERM')
      await exited
    }
  }
}
verify().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
