import type { JobDefinition, JobContext } from '@fsiaonma/elpis'
export default {
  name: 'verify',
  run: (ctx) => ctx.input(ctx),
} satisfies JobDefinition<(ctx: JobContext) => Promise<void>>
