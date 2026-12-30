import { loadCapabilityDefinition, type SkillDefinition } from '@fsiaonma/elpis/nest'
import { teamSkill } from '../modules/room/runtime'

export default {
  ...teamSkill('director'),
  description: '根据已校验的调度方案依次委托本轮参与者',
  capability: { definition: loadCapabilityDefinition('rehearsal.autonomy'), revision: 'v1' },
} satisfies SkillDefinition
