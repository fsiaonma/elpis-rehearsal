const { PrivateProvider } = require('../dist/modules/room/runtime')
module.exports = {
  ai: {
    access: () => null,
    runtime: { maxDelegationDepth: 2 },
    guardrail: { validateArguments: true },
    llm: { default: 'private', models: { private: { use: PrivateProvider } } },
    store: {
      trace: { path: process.env.REHEARSAL_TEST ? '.test/trace' : 'data/trace' },
      memory: { path: process.env.REHEARSAL_TEST ? '.test/memory' : 'data/memory' },
    },
  },
}
