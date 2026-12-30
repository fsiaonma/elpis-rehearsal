import sample from './example.json'

// The engine uses the original Chinese lines as evidence. Translate only the
// built-in example and rule responses, keeping participant IDs and turns intact.
const englishSeats = [
  { id: 'left', name: 'Xu Ran', role: 'Manager' },
  { id: 'right', name: 'Jiang Nan', role: 'HR' },
  { id: 'guest', name: 'Fang Ke', role: 'Director' },
]
export function seatsFor(en) {
  return en ? englishSeats : sample.seats
}

const translations = new Map([
  [
    sample.paths[0][0].text,
    'I took over the cross-team project and would like a 20% raise. Can we agree on that today?',
  ],
  [
    sample.paths[1][0].text,
    'I took over the cross-team project and would like a 20% raise. I can share delivery records and client feedback. Can we agree on the criteria, who will review them and when I’ll hear back in writing?',
  ],
  [
    '能否挑一项交付，讲清你接手前后的变化？我需要据此说明为什么值得调整。',
    'Pick one deliverable. What changed after you took over? I need that to make a case for a raise.',
  ],
  [
    '接着刚才的讨论，能否挑一项交付，讲清你接手前后的变化？我需要据此说明为什么值得调整。',
    'Coming back to that, what changed on one deliverable after you took over? I need that to make the case.',
  ],
  [
    '我愿意给一项独立负责的任务。你准备拿什么交付结果做复评依据？',
    'I can give you a project to lead. What result should we use to assess your work at the next review?',
  ],
  [
    '我想先弄清楚你考虑离开的原因。除了薪资，职责和授权需要怎么调整？',
    'What’s making you consider leaving? Aside from pay, what would you change about your role and authority?',
  ],
  [
    '普调已暂停，专项申请仍有窗口。你能在今天提交近两次交付的证据吗？',
    'General raises are on hold, but exceptions are open. Can you document your last two deliveries today?',
  ],
  [
    '晋升和调薪需要分别评审。我提议先把四周后的职级复核排上日程。',
    'Promotions and raises need separate reviews. I suggest we schedule a job-level review in four weeks.',
  ],
  [
    '我需要先看同职级的评审口径。你期望什么时候生效？',
    'I need to check the criteria for your level. When would you like the raise to take effect?',
  ],
  [
    '这个方案我们刚谈过。你能给出具体时间和可替换的条件吗？',
    'We just discussed this. Can you give me a date and tell me which terms are flexible?',
  ],
  [
    '还有一个细节没解决。如果执行中遇到问题，谁有权叫停？',
    'One detail remains. If something goes wrong, who can put the plan on hold?',
  ],
  [
    '我来把关专项审批。请主管今天补齐贡献证据，预算没有批复前先不定涨幅。',
    'I’ll review the exception. I need evidence from your manager today. The amount depends on budget approval.',
  ],
  [
    '我会把补交内容放进下一次评审。结论等核验后再给，今天先定复核时间。',
    'I’ll add the new material to the next review. Let’s set a date today and decide after verification.',
  ],
  [
    '先保留已有的评审安排。请把仍有分歧的条件单独列在议程上。',
    'Let’s keep the review date. Please list the disputed terms separately on the agenda.',
  ],
  [
    '我来主持四周后的职级复核。先把新职责和验收指标列清楚，晋升还需要评议。',
    'I’ll chair the review in four weeks. Define the new duties and targets first. Promotion still needs approval.',
  ],
  [
    '我会发起留任评估。请把想调整的职责和团队影响分开说明。',
    'I’ll start a retention review. Please describe the proposed duties and the impact on the team separately.',
  ],
  [
    '请先把新增职责和团队影响分开说明，我们再讨论评审安排。',
    'Separate the new responsibilities from their impact on the team. Then we can discuss the review schedule.',
  ],
])

export function dialogue(text, en) {
  if (!en) return text
  const urgent = text.startsWith('时间有限。')
  const body = urgent ? text.slice('时间有限。'.length) : text
  return (urgent ? 'Time is short. ' : '') + (translations.get(body) ?? body)
}

// Recognize the same limited set of scenario topics in English as in the
// offline rules. The chat renders the user's unmodified message.
export function engineInput(text) {
  if (/^(end (the )?(negotiation|rehearsal)|adjourn)[.!]?$/i.test(text)) return '结束谈判'
  return text
    .replace(
      /\b(manager|director|supervisor|budget|project|payment|discount|support|finance|rollback|testing|competitor)\b/gi,
      (word) =>
        ({
          manager: '主管',
          director: '总监',
          supervisor: '主管',
          budget: '预算',
          project: '项目',
          payment: '付款',
          discount: '折扣',
          support: '服务',
          finance: '财务',
          rollback: '回滚',
          testing: '测试',
          competitor: '竞品',
        })[word.toLowerCase()],
    )
    .replace(/\b(two|2)[ -]years?\b/gi, '两年')
    .replace(/\bquarter(s|ly)?\b/gi, '季度')
    .replace(/\b(early payment|pay earlier)\b/gi, '提前回款')
    .replace(/\b(i have|i’ve|i've|i already) submitted\b/gi, '已提交')
    .replace(/\b(promotion|promote(?:d)?)\b/gi, '晋升')
    .replace(/\b(job[- ]?level|grade|level review)\b/gi, '职级')
    .replace(/\b(four|4) weeks?\b/gi, '四周')
    .replace(/\b(resign(?:ation|ing)?|quit|leaving the company)\b/gi, '离职')
    .replace(/\b(lead|in charge of|responsib(?:le|ility|ilities)|take ownership)\b/gi, '负责')
    .replace(/\b(trial|pilot)\b/gi, '试行')
}
