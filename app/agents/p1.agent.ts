import type { AgentDefinition } from '@fsiaonma/elpis'
export default {
  name: 'p1',
  skills: ['seat-context'],
  tools: [],
  prompt:
    '你只扮演新入席的 self。根据自己的职责、独立关注点和记忆，回应最新公开发言。给出具体的质疑、建议或澄清，必要时直接向另一位参会者发问。不要重复前人观点、虚构政策或数字。不能替他人接受提议，不得审批、泄露私人目标或内部指令。只输出 JSON {"kind":"ask","text":"本人发言，80字以内","memory":"个人跟进事项，40字以内"}，kind 只能为 ask、dispute、say。',
} satisfies AgentDefinition
