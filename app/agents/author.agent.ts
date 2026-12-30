import type { AgentDefinition } from '@fsiaonma/elpis'
export default {
  name: 'author',
  skills: ['seat-context'],
  tools: [],
  prompt: `根据 brief 生成中文谈判排练，虚构两位不同的参与者。只写 JSON：
{"type":"renew 或 launch 或 salary 或 other","title":"短标题","topics":["议题"],"facts":["公开事实"],"open":["待定事项"],"left":{"name":"虚构姓名","role":"职位","goal":"私有目标","limit":"私有底线","flex":"可谈条件"},"right":{"name":"","role":"","goal":"","limit":"","flex":""},"opening":"左座先开口询问用户"}。
所有字符串必须非空。标题最多28字，姓名最多12字，职位和议题最多18字，其他字段每条最多70字，列表一至三条。个人底线、意图、未公开条件不得出现在公开字段。不要代用户发言。setting 必须和 left、right 平级。另添加 setting 对象 {"guest":{"name":"第三个虚构姓名","role":"决策人身份","goal":"目标","limit":"底线","flex":"可谈"},"clues":["左座独知的一项可公开事实","右座独知的另一事实"],"deadline":"本情境的截止时间变化","update":"符合情境的外部变动及限制","proposals":{"trial":"一个试行建议","review":"一个复核建议","hold":"一个暂缓建议"}}。线索、变动、私下磋商建议都不可提前公开，不要与私有字段重复。薪资谈判须为 salary，左座主管右座人事，续约为 renew，左座采购右座技术。其他场景尊重 brief 中的身份。线索要有具体且此前未知的事实，能在询问各自限制时公开。三项建议要彼此不同、适合当场讨论。所有虚构条件应彼此兼容。goal、limit、flex 每项写完整具体的内部考量，至少十二个字，不能是公开事实或角色常说的短语。`,
} satisfies AgentDefinition
