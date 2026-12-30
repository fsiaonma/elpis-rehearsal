import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes, randomUUID } from 'node:crypto'
import {
  closeSync,
  existsSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { serialize, deserialize } from 'node:v8'
import { check, Fault, type Room } from './core'
import { Records, describe, type Entry, type HistoryItem } from './records'
export * from './records'

function io<T>(action: () => T): T {
  try {
    return action()
  } catch (err) {
    if (err instanceof Fault) throw err
    throw new Fault('storage')
  }
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const magic = Buffer.from('ERP1')
// No browser bearer or encryption key is written to this directory. Each room
// has a distinct key derived from the installation's random HttpOnly cookie.
function key(owner: string, id: string) {
  return Buffer.from(hkdfSync('sha256', owner, id, 'elpis-rehearsal/room/v1', 32))
}
export class Archive extends Records {
  constructor(
    private root = join(process.env.REHEARSAL_TEST ? '.test' : 'data', 'archive', process.env.PORT || '8042'),
  ) {
    super()
  }
  private dir(owner: string) {
    check(uuid.test(owner), 'denied')
    return join(this.root, createHash('sha256').update(owner).digest('hex'))
  }
  known(owner: string) {
    return uuid.test(owner) && existsSync(this.dir(owner))
  }
  register(owner: string) {
    io(() => mkdirSync(this.dir(owner), { recursive: true, mode: 0o700 }))
  }
  private filename(owner: string, id: string) {
    check(uuid.test(id), 'denied')
    return join(this.dir(owner), id + '.room')
  }
  read(owner: string, id: string): Entry {
    const file = this.filename(owner, id)
    check(existsSync(file), 'denied')
    return io(() => {
      const data = readFileSync(file)
      check(data.length > 32 && data.subarray(0, 4).equals(magic), 'storage')
      const decipher = createDecipheriv('aes-256-gcm', key(owner, id), data.subarray(4, 16))
      decipher.setAuthTag(data.subarray(16, 32))
      const plain = Buffer.concat([decipher.update(data.subarray(32)), decipher.final()])
      // V8 structured clone preserves shared turn references used by compare().
      const value = deserialize(plain) as Entry
      check(value.id === id && value.room?.branches[value.active] && Array.isArray(value.reviews), 'storage')
      return value
    })
  }
  protected write(owner: string, e: Entry) {
    const target = this.filename(owner, e.id)
    io(() => {
      const iv = randomBytes(12)
      const cipher = createCipheriv('aes-256-gcm', key(owner, e.id), iv)
      const encrypted = Buffer.concat([cipher.update(serialize(e)), cipher.final()])
      const bytes = Buffer.concat([magic, iv, cipher.getAuthTag(), encrypted])
      const temp = target + '.' + randomUUID() + '.tmp'
      const fd = openSync(temp, 'wx', 0o600)
      try {
        try {
          writeFileSync(fd, bytes)
          fsyncSync(fd)
        } finally {
          closeSync(fd)
        }
        renameSync(temp, target)
      } catch (error) {
        try {
          unlinkSync(temp)
        } catch {}
        throw error
      }
    })
    return e
  }
  create(owner: string, id: string, room: Room, active = 0, revision = 0) {
    check(!existsSync(this.filename(owner, id)), 'conflict')
    check(room.branches[active])
    return this.write(owner, { id, room, revision, active, updated: Date.now(), reviews: [] })
  }
  history(owner: string) {
    const rooms: HistoryItem[] = []
    let unreadable = 0
    for (const name of io(() => readdirSync(this.dir(owner)))) {
      if (!name.endsWith('.room')) continue
      try {
        rooms.push(describe(this.read(owner, name.slice(0, -5))))
      } catch {
        unreadable++
      }
    }
    rooms.sort((a, b) => b.updated - a.updated)
    return { rooms, unreadable }
  }
}
