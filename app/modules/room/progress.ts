import type { LangGraphOrchestratorService } from '@fsiaonma/elpis/nest'
import { Fault } from './core'

// Never forward raw graph events, role identities, inputs or trace IDs.
// The browser sees phase changes and completed path counts only.
export function withProgress(
  runtime: LangGraphOrchestratorService,
  notify: (phase: string) => void,
): Pick<LangGraphOrchestratorService, 'run' | 'invokeDelegatedAgent'> {
  return {
    invokeDelegatedAgent: runtime.invokeDelegatedAgent.bind(runtime),
    async run(agent, input, options) {
      let completed = 0
      let reported = ''
      const update = (phase: string) => {
        if (reported !== phase) notify(phase)
        reported = phase
      }
      for await (const event of runtime.streamRun(agent, input, options)) {
        if (event.event === 'done') return event.data
        if (event.event !== 'step') continue
        const step = event.data
        if (step.type === 'skill' && step.name === 'project-path' && !step.error) {
          update('已推演 ' + ++completed + '/3')
        } else if (step.type === 'delegation' && step.status === 'running') {
          if (agent === 'director') update('回应中')
          if (agent === 'reviewer') update('拟写中')
          if (agent === 'proxy' && !completed) update('三路推演中')
        } else if (step.type === 'skill' && step.name === 'seat-context' && !step.agent && !step.error) {
          if (agent === 'director') update('协商中')
          if (agent === 'reviewer') update('复盘中')
          if (agent === 'proxy') update('生成策略中')
        }
      }
      throw new Fault('provider')
    },
  }
}
