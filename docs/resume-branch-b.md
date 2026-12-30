# 重启后只续演 B · Resume only branch B after a restart

[中文](#中文) · [English](#english) · [Commands](#commands) · [Checks](#checks)

## 中文

同一场调薪排练里，两支先一起问评审条件，再由 A 直接谈涨薪、B 提议复核交付和职责。重启服务后，继续 B 的第三轮，A 与前两轮的对比复盘应该保持原样。用另一位访客的身份访问，历史应为空，直接读原房间应被拒绝。

[浏览器演示](https://fsiaonma.github.io/elpis-rehearsal/demo/)使用当前标签页的会话存储。要验证跨进程恢复，请运行下面的本机服务测试。[固定源码](https://github.com/fsiaonma/elpis-rehearsal/tree/4d33231230850af1c364e352d53058825fda00e9)为预演 1.0.0，锁定 `@fsiaonma/elpis@3.0.0`。本例只使用合成对话与离线回答，无需密钥、模型或云账号。

在空目录使用 Node.js 22.12+、npm 9+ 和 Git。请使用未配置模型的终端，不放入 `.env`，不连接已有存档。先运行[命令](#commands)，核对提交和退出状态。该版本会在隔离测试目录中启动四次进程，保持原身份并模拟另一身份。两行 `PASS` 都出现并且退出码为 0 才算成功。

若报告 `test server unavailable`，请先查端口和构建。维护者在本机故意占用测试端口时退出 1，改用空闲端口 29658 后两项均通过。端口占用是可能原因之一。不要停止其他人的服务。若身份隔离或复盘检查失败，保留已脱敏的失败步骤，使用新的干净副本复查。这个案例没有覆盖跨机器恢复、并发写保护或生产模型效果。

## English

One salary negotiation splits into two paths. Both paths start with the review criteria. A then asks for a raise directly. B proposes reviewing delivery and changes in responsibilities. Continue B after a server restart. A and the earlier comparison must stay intact. A second visitor should have an empty history and receive HTTP 403 when requesting the first visitor’s room.

The [browser demo](https://fsiaonma.github.io/elpis-rehearsal/demo/) uses this tab’s session storage. The [pinned source](https://github.com/fsiaonma/elpis-rehearsal/tree/4d33231230850af1c364e352d53058825fda00e9) runs Rehearsal 1.0.0 on `@fsiaonma/elpis@3.0.0`. This exercise uses synthetic dialogue and offline responses across four local processes.

Start in an empty directory with Git, Node.js 22.12+ and npm 9+. Use a clean shell without provider credentials, a local `.env` or existing archives. Check the commit before installing. Expect both `PASS` lines and exit code 0.

If you see `test server unavailable`, check the build and the port. A deliberately occupied port gave exit code 1 in the maintainer check. Retrying on free port 29658 passed both checks. Other startup errors can produce this message. Leave unrelated services running. If isolation or history fails, record the failing step without private values and retry in a new copy. The exercise does not cover multi-host recovery, concurrent writers or live model quality.

## Commands

```sh
git clone https://github.com/fsiaonma/elpis-rehearsal.git
cd elpis-rehearsal
git switch --detach 4d33231230850af1c364e352d53058825fda00e9
git rev-parse HEAD
node -v
npm -v
npm ci --ignore-scripts
npm run build
npm test
REHEARSAL_TEST_PORT=29748 npm run verify:restart
```

PowerShell 用户将最后一行替换为以下两行。For PowerShell, replace the last line with these two commands.

```powershell
$env:REHEARSAL_TEST_PORT = '29748'
npm run verify:restart
```

## Checks

[核对脚本 / Test source](https://github.com/fsiaonma/elpis-rehearsal/blob/4d33231230850af1c364e352d53058825fda00e9/scripts/restart.cjs)

```text
PASS restart without provider: full room, shared prefix, previous analysis and owner isolation
PASS continued branch after restart; sibling and old reviews unchanged at next restart offline
```

| 进程 / Process | 应验证的结果 / Expected result |
| --- | --- |
| 1 | A、B 各两轮，保存对比复盘 / Two turns per path and one saved comparison |
| 2 | 原身份读回两支，另一身份直读 403 / Owner reads both paths, second visitor gets 403 |
| 3 | 只续 B，原复盘不变 / Only B advances, original comparison preserved |
| 4 | 两支均与上次保存一致 / Both paths match the last saved state |

自愿复跑可自行记录日期、版本、通过和失败步骤、重试、收到的帮助与用时。请勿公开 Cookie、日志原文、真实对话或存档。

For a voluntary rerun, keep a private note of the date, versions, passed and failed steps, retries, assistance and time. Keep cookies, raw logs, actual conversations and archives private.
