// Stage directions use only the public line and the visible seating chart.
// They never feed back into the conversation, ledger, or stored room.
import type { Seat, Speech } from './core'

export type PublicLine = Pick<Speech, 'by' | 'text'> & Partial<Pick<Speech, 'id' | 'kind' | 'decision'>>
type Person = { id: Seat; name: string; role: string }
type Tone = 'question' | 'agreement' | 'proposal' | 'concern' | 'neutral'
export type Expression = Tone | 'consider' | 'listen' | 'soft'
export type Gesture = 'nod' | 'lean' | 'tilt' | 'recoil' | 'explain' | 'rest'
export function toneOf(line: PublicLine): Tone {
  const { text, kind, decision } = line
  if (kind === 'accept' || decision === 'preapprove') return 'agreement'
  if (
    kind === 'dispute' ||
    decision === 'defer' ||
    /不同意|不能|无法|不行|拒绝|没法|做不到|不接受|否决|风险太高/.test(text)
  )
    return 'concern'
  if (kind === 'ask' || /[?？]|能否|怎么|为什么|哪位|请问|可否/.test(text)) return 'question'
  if (/同意|赞成|支持|没问题|确认接受|感谢|谢谢|达成一致|通过了/.test(text)) return 'agreement'
  if (kind === 'offer' || decision === 'schedule' || /提议|建议|方案|不妨|试行|可以先|我希望/.test(text))
    return 'proposal'
  if (/担心|风险|受限|分歧|紧张|不足|暂停|延期|困难|质疑|不确定|问题/.test(text)) return 'concern'
  return 'neutral'
}
const topics = [
  [/财务|预算|采购|会计|出纳/, /预算|成本|金额|降价|回款|利润|%|％/],
  [/人力|人事|HR|招聘/i, /薪|调岗|人事|绩效|职级|晋升|HR/i],
  [/研发|技术|产品|工程/, /技术|交付|风险|延期|上线|质量|工期/],
  [/法务|律师|合规/, /条款|协议|合规|合同|责任/],
  [/总监|决策|主管|经理|负责人/, /审批|预批|签字|决定|评审|拍板/],
]
export function directions(people: Person[], line?: PublicLine) {
  const source = people.findIndex((p) => p.id === line?.by)
  const tone = line ? toneOf(line) : 'neutral'
  const text = line?.text ?? ''
  const named = people.findIndex(
    (p, i) =>
      i !== source &&
      (text.startsWith(p.name) || text.includes('请' + p.name) || text.includes('@' + p.name)),
  )
  const interested = people.map(
    (p, i) => i !== source && topics.some(([job, subject]) => job.test(p.role) && subject.test(text)),
  )
  const lead = named >= 0 ? named : interested.indexOf(true)
  const seed = Array.from(text).reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 997, 0)
  return people.map((p, i) => {
    const speaker = i === source
    const target = speaker ? named : source
    // Positive values turn toward screen right. The player sits in the foreground.
    const gaze =
      target < 0
        ? ((people.length - 1) / 2 - i) * 0.13
        : Math.sign(target - i) * Math.min(1, 0.78 + Math.abs(i - target) * 0.07)
    const relevant = i === named || interested[i]
    const variant = (seed + i) % 3
    let expression: Expression = 'listen',
      gesture: Gesture = 'rest'
    if (speaker) {
      expression = tone
      gesture =
        tone === 'agreement'
          ? 'nod'
          : tone === 'question'
            ? 'tilt'
            : tone === 'concern'
              ? 'recoil'
              : 'explain'
    } else if (line) {
      if (tone === 'agreement') {
        expression = variant === 1 ? 'listen' : 'soft'
        gesture = relevant || variant !== 1 ? 'nod' : 'lean'
      } else if (tone === 'concern') {
        expression = relevant || variant === 0 ? 'concern' : 'consider'
        gesture = relevant ? 'lean' : variant === 1 ? 'tilt' : 'recoil'
      } else if (tone === 'question') {
        expression = relevant ? 'question' : variant === 0 ? 'consider' : 'listen'
        gesture = relevant ? 'lean' : variant === 1 ? 'tilt' : 'rest'
      } else if (tone === 'proposal') {
        expression = relevant || variant !== 1 ? 'consider' : 'listen'
        gesture = relevant ? 'tilt' : variant === 0 ? 'lean' : 'rest'
      } else if (relevant || variant === 0) {
        gesture = 'lean'
      }
    }
    // Only one listener leads with a hand gesture. Others react with posture and gaze.
    const hand = speaker
      ? tone === 'proposal' || (tone === 'neutral' && variant === 1)
        ? 'palm'
        : tone === 'question' && variant === 0
          ? 'point'
          : tone === 'concern' && variant === 2
            ? 'palm'
            : 'still'
      : expression === 'consider' && i === lead
        ? 'chin'
        : 'still'
    return { hand, gaze, expression, gesture, delay: speaker ? 0 : 110 + ((i * 137 + seed) % 315), speaker }
  })
}
export type Direction = ReturnType<typeof directions>[number]
export function duration(text: string) {
  return Math.max(
    1900,
    Math.min(6200, Array.from(text).length * 105 + (text.match(/[，。？！、；]/g)?.length ?? 0) * 115),
  )
}
// Relative timing: close at punctuation, vary the aperture and width between beats.
export function phrasing(text: string) {
  const glyphs = Array.from(text.replace(/\s+/g, '')).slice(0, 260)
  const beats: { time: number; open: number; width: number }[] = [{ time: 0, open: 0, width: 1 }]
  let time = 0
  const stride = Math.max(1, Math.ceil(glyphs.length / 35))
  for (let i = 0; i < glyphs.length;) {
    const c = glyphs[i]
    if (/[，。！？；,.!?、：…]/.test(c)) {
      beats.push({ time: (time += 1.45), open: 0, width: 1 })
      i++
      continue
    }
    const code = c.charCodeAt(0)
    beats.push({ time: (time += 0.5), open: 0.5 + (code % 6) * 0.1, width: 0.7 + (code % 5) * 0.1 })
    beats.push({ time: (time += 0.5), open: 0, width: 1 })
    i++
    for (let j = 1; j < stride && i < glyphs.length && /[\p{L}\p{N}]/u.test(glyphs[i]); j++) i++
  }
  return beats.map((b) => ({
    offset: b.time / (time || 1),
    transform: 'scale(' + b.width + ', ' + b.open + ')',
  }))
}
