import { loadCapabilityDefinition, type SkillDefinition } from '@fsiaonma/elpis/nest'
import { current } from '../modules/room/runtime'
import { check } from '../modules/room/core'
export default {
  name: 'seat-context',
  description: '仅加载此 Agent 当前获准查看的场景与路径',
  inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  capability: { definition: loadCapabilityDefinition('rehearsal.context'), revision: 'v1' },
  async execute(input, ctx) {
    const call = current.getStore()
    check(call && call.agent === ctx.agentName && !call.view && input && !Object.keys(input).length, 'denied')
    call.signal.throwIfAborted()
    call.view = call.read()
    return { ready: true }
  },
} satisfies SkillDefinition
