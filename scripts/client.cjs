const md5 = require('md5')
const base = 'http://127.0.0.1:' + (process.env.PORT || 8042)
module.exports = function client() {
  let cookie = ''
  return async (body, path = '/api/rehearsal', signed = true) => {
    const st = String(Date.now())
    const headers = { 'Content-Type': 'application/json', cookie }
    if (signed) Object.assign(headers, { s_t: st, s_sign: md5('klx05hb3n1c9ujp8uhxbs2ikkiowp212_' + st) })
    const res = await fetch(base + path, {
      method: body ? 'POST' : 'GET',
      headers,
      body: body ? JSON.stringify(body) : undefined,
    })
    if (res.headers.has('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0]
    return { status: res.status, ...(await res.json()) }
  }
}
