process.env._ENV = 'production'
process.env.PORT = process.env.PORT || '8042'
process.env.IP = '127.0.0.1'
const { serverStart } = require('@fsiaonma/elpis')
serverStart({ name: '预演 · 现实情境模拟器', homePage: '/view/room', aiRuntime: true }).then((app) => {
  app.enableShutdownHooks()
  console.log('预演 http://localhost:' + process.env.PORT + '/')
})
