import { loadCapabilityDefinition, type SkillDefinition } from '@fsiaonma/elpis/nest'
import { teamSkill } from '../modules/room/runtime'

export default {
  ...teamSkill('proxy'),
  description: '从相同快照委托导演推演指定策略',
  capability: { definition: loadCapabilityDefinition('rehearsal.explore'), revision: 'v1' },
} satisfies SkillDefinition
