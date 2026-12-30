import { en } from '../language'
import { dialogue } from '../dialogue'
import labels from './labels.json'
import scenes from './scenes.json'

const builtins = new Map(Object.entries({ ...labels.en, ...scenes }))
const patterns = [
  [/^第 (\d+) 轮$/, 'Round $1'],
  [/^共同经历了 (\d+) 轮$/, '$1 shared rounds'],
  [/^打开路径 (\w)$/, 'Open path $1'],
  [/^从 (\w) 第 (\d+) 轮改写$/, 'From $1, round $2'],
  [/^回看第 (\d+) 轮发言$/, 'Replay round $1'],
  [/^回看(.+)的发言$/, (_, n) => 'Replay ' + render(n)],
  [/^请(.+)回应$/, (_, n) => 'Ask ' + render(n) + ' to reply'],
  [/^等待(.+)回应 · (.+)$/, (_, n, count) => 'Waiting for ' + render(n) + ' · ' + count],
  [/^采购希望降价\s*(\d+)%$/, 'Procurement wants a $1% discount.'],
  [/^这次续约，我们希望价格能降\s*(\d+)%.*$/, 'We want a $1% discount for the renewal. What can you offer?'],
  [/^这次续约，我们需要把费用再压一压。你们能给出什么方案？$/, 'We need to reduce costs. What can you offer?'],
  [
    /^(.+)加入讨论，可决定下一步的评审安排。$/,
    (_, who) => render(who) + ' joined to decide the next review step.',
  ],
  [/^(.+?)\s*(加入|入席)$/, (_, who) => render(who) + ' joined'],
  [/^(.+) 将参与讨论，负责评审安排。$/, (_, who) => render(who) + ' will coordinate the review.'],
  [/^(.+)与(.+)私下交换意见，未公开内容。$/, (_, a, b) => render(a) + ' and ' + render(b) + ' spoke privately.'],
  [/^关于「(.+)」，我想先听听你最希望今天定下哪一件事？$/, 'What do you most want to settle today about “$1”?'],
  [/^关于「(.+)」，双方可以先核实哪些事实？$/, 'What can we verify together about “$1”?'],
  [/^关于「(.+)」，我们能否先试一周，再一起确认是否继续？$/, 'Could we try “$1” for a week before deciding?'],
  [/^关于(.+)，我提议先确认一周的试行范围。$/, 'Let’s agree on a one-week trial for “$1”.'],
  [/^我确认接受「(.+)」$/, (_, s) => 'I accept “' + render(s) + '”'],
  [/^从(.+)的角度，我想核实「.*」这件事。(.+)$/, (_, role, ask) => render(role) + ' — ' + render(ask)],
  [
    /^我听到的是「(.+)」。谁来跟进，什么时候一起复核？$/,
    'I heard “$1”. Who will follow up, and when do we review it?',
  ],
  [/^按「(.+)」执行，第一步需要我们承担什么成本？$/, 'What would the first step of “$1” cost us?'],
  [/^你说的「(.+)」对本年支出有什么影响？.*$/, 'How would “$1” affect our annual spending? I need a number.'],
  [/^「(.+)」可以给首批用户一个交代。.*$/, '“$1” could work. Who chooses the first users and notifies the rest?'],
  [
    /^回滚我可以负责演练。「(.+)」要怎样验收.*$/,
    'I can rehearse rollback. How will we decide whether “$1” is ready?',
  ],
  [
    /^如果按「(.+)」走，原定日期还对外展示什么？.*$/,
    'If we go with “$1”, what can we show on the original date? When can we notify users?',
  ],
  [/^待确认 · (.+) 已表态$/, (_, names) => 'Pending · ' + render(names) + ' confirmed'],
]
const prefixes = [
  ['我们讨论后提议，', 'Our proposal is to '],
  ['我想换个方案，', 'Here is an alternative. '],
  ['接着刚才的问题，', 'On that question, '],
  ['接着刚才的讨论，', 'Following up, '],
  ['时间有限。', 'Time is short. '],
]
function render(s) {
  if (builtins.has(s)) return builtins.get(s)
  if (!s || !/[\u3400-\u9fff]/.test(s)) return s
  const line = dialogue(s, true)
  if (line !== s && !/[\u3400-\u9fff]/.test(line)) return line
  for (const [start, prefix] of prefixes) if (s.startsWith(start)) return prefix + render(s.slice(start.length))
  if (/^[A-X] · \d+ 项待确认/.test(s))
    return s.replaceAll('项待确认，', 'pending, ').replaceAll('项共同接受', 'agreed')
  for (const [pattern, replacement] of patterns) if (pattern.test(s)) return s.replace(pattern, replacement)
  if (/^路径 [A-X] /.test(s))
    return s
      .replace(/路径 ([A-X])/g, 'Path $1')
      .replace(
        /追问|提出方案|提出异议|明确接受|回应|停留在分叉点|进入私下磋商|邀请新成员|结束对话/g,
        (w) => ' ' + render(w),
      )
      .replace(/许然|江南|方珂|林岚|周屿|叶宁|陈默|顾远|程禾|林舟/g, render)
      .replaceAll('。', '. ')
      .replaceAll('、', ', ')
  if (s.includes(' · ')) return s.split(' · ').map(render).join(' · ')
  if (s.includes('、')) return s.split('、').map(render).join(', ')
  const lead = s.match(/^([^，]{1,12})，(.+)$/)
  if (lead && builtins.has(lead[1])) return render(lead[1]) + ', ' + render(lead[2])
  return s
}
export function text(value) {
  const s = String(value ?? '')
  return s.replace(
    /^(\s*)([\s\S]*?)(\s*)$/,
    (_, before, body, after) =>
      before + (en.value ? render(body) : Object.hasOwn(labels.zh, body) ? labels.zh[body] : body) + after,
  )
}
