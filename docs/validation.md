# 现实情境模拟器 · 离线回归及初版验收记录

最新的在线验证见[真实模型验收](live.md)。下文中的配置缺口仅描述接入前的离线版本。

2026-12-30，本机 Node.js 22.22.0、npm 10.9.4、Elpis 3.0.0。全部场景均为合成数据。服务监听 127.0.0.1 的 8042 端口，无 HMR 进程。

| 检查 | 结果 |
| --- | --- |
| npm run build、npm run dev | TypeScript 后端、vue-tsc、Elpis Vite 构建成功。Nest 加载 RoomController，注册 author、director、left、right、guest、proxy 六个 Agent 和 seat-context Skill |
| npm test | 16/16 通过。覆盖角色与记忆隔离、分支快照、复盘引用、条件确认、未预设提议、异常与上限、主动结束、私有字段直出、私密备注、私下协商、角色线索、变动回退、并行失败回滚、因果引用与决策权限 |
| npm run verify:business | 八项能力文件检查通过，独立 Job 验证运行时注册、Skill 实际调用、可见上下文、三个场景、分歧引用及提议状态。模拟供应商返回错误 JSON、超时和正常数据，重试成功 |
| capability snapshot --check、impact --strict | 八项均 matched，重扫 completed。覆盖 app/modules、app/agents、app/skills。页面和运行时行为由其他测试验证 |
| npm run verify:http | 缺签名被拒。跨会话读取、改写和复盘均为 HTTP 403。伪造身份字段被拒。重复提交同一版本仅一笔成功，另一笔 HTTP 409。内置 Agent 列表及调用返回框架拒绝码 40301，Trace 返回 40401 |
| 存储 | 读取 Job 刷盘后的实际 Trace，核对固定输入和 Skill 状态。9042 全流程验收扫描 1476 个本项目日志及运行文件，未发现本次合成请求标记。检查前端产物未见项目密钥变量、服务端提示词和测试私有目标 |
| npm run verify:ui | Chrome 桌面 1440×930 和模拟手机 390×844 均通过。验证缺配置保留场景、两个独立上下文访问拒绝、暂停、报价、重说取消、错误保留草稿、重试新分支、刷新、切换、复盘带回、非销售新提议和单项承诺。无页面脚本异常或页面级横向溢出 |

## 全流程复验

已执行 `npm run verify:all`，在 9042 启动独立服务，完成全部测试后关闭，保留 8042 体验服务。桌面和手机还分别跑满 12 轮，验证收场后不能继续发言。从原路径第 6 轮改说，再从新路径第 4 轮改说，刷新后仍可选择三条路径进行任意对照。切回原路径保留完整 12 轮。

## 五项能力的实测结果

| 体验 | 检查与证据 |
| --- | --- |
| 自主行动 | 谈加薪场景不输入任何发言，自动旁听到第 2 轮。两名角色先选择方案及反提议，再公开一项建议并提出异议。手动停止，确认没有伪造用户发言，再继续一轮 |
| 信息不对称 | 磋商的报价与反提议不返回网页，调度器、策略代理和临时决策者拿不到两人的私聊。询问调薪限制后才出现人事线索，回退到问题之前不会继承它 |
| 情境变化 | 旁听期间总监入场，调薪问题触发预算通知。另测材料未交与实际补交后评审状态不同，以及上线出现故障后的暂缓决定。决策者无法代替三方签约 |
| 平行推演 | 在第 4 轮选择改写，再选第 1 轮之前为起点。三条策略分别推进两轮，比较 B 和 C，接管 D 继续发言。刷新后四条路径仍在，原路径完整。失败用例验证三路中一路失败时原房间不变 |
| 因果复盘 | 实际点击节点并回到对应回合改写。逐条检查节点 ID 唯一、连线只指向同一路径已有节点，引用与原句一致。时钟事件和话题引发的事件分别标记 |

独立 Job 还以模拟 Chat Completions 响应跑通场景生成、私下交换、决策者和策略代理。此项仅验证协议和状态更新，不作为真实模型质量证据。

## 关键观察

在第 1 轮前重说，A 的 10% 没有进入 B 的公开对话或角色输入。A 的采购提出异议，B 的采购和技术分别追问付款与服务。两条路径均有一项待确认，零项共同接受。合伙人场景临时加入 83 家文具店试用后，单独确认演练回滚不会确认试用范围。

首轮检查发现窄屏裁图和复盘重复引用，已调整并重新截图。Elpis 内置接口的拒绝通过响应业务码表达，验收脚本按包内实际协议核对。正式包不含起步模板，在线快速开始当时无法访问，使用包内源码、CLI、维护文档和库存示例核对。

| 页面 | 桌面 | 手机 |
| --- | --- | --- |
| 自动旁听 | [私下磋商与公开提案](screenshots/desktop-observe.png) | [旁听](screenshots/mobile-observe.png) |
| 情境变化 | [总监入场与线索](screenshots/desktop-discovery.png) | [预算通知](screenshots/mobile-discovery.png) |
| 选择起点 | [策略选择](screenshots/desktop-plan.png) | [策略选择](screenshots/mobile-plan.png) |
| 平行推演 | [三条路径](screenshots/desktop-worlds.png) | [切换策略](screenshots/mobile-worlds.png) |
| 因果图 | [因果复盘](screenshots/desktop-cause.png) | [因果复盘](screenshots/mobile-cause.png) |
| 入场 | [首页](screenshots/desktop-home.png) | [首页](screenshots/mobile-home.png) |
| 直接让价 | [路径 A](screenshots/desktop-offer.png) | [路径 A](screenshots/mobile-offer.png) |
| 附带条件 | [路径 B](screenshots/desktop-branch.png) | [路径 B](screenshots/mobile-branch.png) |
| 原话复盘 | [复盘](screenshots/desktop-review.png) | [复盘](screenshots/mobile-review.png) |
| 延期上线 | [试用提议](screenshots/desktop-launch.png) | [试用提议](screenshots/mobile-launch.png) |

## 验证缺口

本项目未提供真实模型配置。未向外部模型发送请求，未验证实际服务认证、真实输出稳定性、供应商延迟、成本或陌生场景的协商质量。手机测试使用 Chrome 模拟视口和触控，未做实体 iOS 或 Android 设备验收。仅适合本机个人试用。
