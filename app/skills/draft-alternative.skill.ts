import { loadCapabilityDefinition, type SkillDefinition } from '@fsiaonma/elpis/nest'
import { teamSkill } from '../modules/room/runtime'

export default {
  ...teamSkill('reviewer'),
  description: '委托策略代理仅依据分叉前公开事件改写一句',
  capability: { definition: loadCapabilityDefinition('rehearsal.review'), revision: 'v1' },
} satisfies SkillDefinition
