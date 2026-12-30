<script setup>
import { ref, computed, watch, defineAsyncComponent } from 'vue'
import { ArrowRight, ArrowUpRight, ArrowDown, Copy, Check } from 'lucide-vue-next'
import Studio from './Studio.vue'
import sample from './example.json'
import table from '../docs/screenshots/desktop-replay.png'
import worlds from '../docs/screenshots/desktop-worlds.png'
import cause from '../docs/screenshots/desktop-cause.png'

const Chat = defineAsyncComponent(() => import('./Chat.vue'))
const elpis = 'https://fsiaonma.github.io/elpis/'
const props = defineProps({ demo: Boolean })
const repo = 'https://github.com/fsiaonma/elpis-rehearsal'
const home = props.demo ? '../' : './'
const en = ref(false),
  feature = ref(0),
  copied = ref(false)
try {
  en.value = sessionStorage.getItem('rehearsal-language') === 'en'
} catch {}
const t = (zh, eng) => (en.value ? eng : zh)
watch(
  en,
  () => {
    document.documentElement.lang = t('zh-CN', 'en')
    document.title = props.demo
      ? t('预演 · 加薪谈判示例 | Elpis Rehearsal', 'Asking for a raise | Elpis Rehearsal')
      : t('预演 Elpis Rehearsal · 和 AI 练习谈判', 'Elpis Rehearsal · Practice negotiations with AI')
    try {
      sessionStorage.setItem('rehearsal-language', t('zh', 'en'))
    } catch {}
  },
  { immediate: true },
)
const features = computed(() => [
  [
    t('和不同立场的人谈', 'Bring more voices to the table'),
    t(
      '主管看交付，HR 看制度，总监看预算。点座位直接提问，也可以先旁听他们如何讨论你的提议。',
      'Your manager cares about results, HR about policy and the director about budget. Ask one of them a question or listen as they discuss your proposal.',
    ),
    table,
  ],
  [
    t('回到同一句，换个说法', 'Try a different line'),
    t(
      '点「重说」保留原来的对话。也可以让策略 Agent 从同一轮出发，尝试三种不同的谈法。',
      'Rewrite a line without losing the original conversation, or have the strategy agent try three approaches from the same moment.',
    ),
    worlds,
  ],
  [
    t('对照原话复盘', 'Trace the turning point'),
    t(
      '从复盘点回原话，看对方在哪一轮改了口。把建议带回桌上，验证它是否真的有用。',
      'Follow a review back to the exact words behind a shift in position. Take a suggested reply back to the table and test it.',
    ),
    cause,
  ],
])
const lines = sample.paths[0].slice(1)
const commands = 'git clone ' + repo + '.git\ncd elpis-rehearsal\nnpm ci\nnpm run dev'
async function copy() {
  try {
    await navigator.clipboard.writeText(commands)
    copied.value = true
    setTimeout(() => (copied.value = false), 2000)
  } catch {
    const range = document.createRange()
    range.selectNodeContents(document.querySelector('pre'))
    const s = getSelection()
    s.removeAllRanges()
    s.addRange(range)
  }
}
</script>
<template>
  <header class="wrap">
    <a class="brand" :href="home"
      ><img :src="home + 'icon.svg'" width="34" height="34" alt="" /><span v-if="!en" lang="zh-CN">预演</span>
      Elpis Rehearsal</a
    >
    <nav>
      <a :href="home + '#features'">{{ t('功能', 'Features') }}</a>
      <a :href="home + '#start'">{{ t('本地运行', 'Quick start') }}</a>
      <a :href="home + 'demo/'" :aria-current="demo ? 'page' : undefined">{{ t('使用示例', 'Example') }}</a>
      <a :href="elpis">{{ t('Elpis 官网', 'Elpis') }}<ArrowUpRight /></a>
      <a class="wide" :href="repo">GitHub <ArrowUpRight /></a>
    </nav>
    <div class="locale" role="group" :aria-label="t('选择语言', 'Language')">
      <button type="button" lang="zh-CN" :aria-pressed="!en" @click="en = false">中文</button>
      <button type="button" lang="en" aria-label="English" :aria-pressed="en" @click="en = true">EN</button>
    </div>
  </header>
  <main v-if="!demo">
    <section class="hero wrap">
      <div>
        <div class="label">
          <i /> {{ t('多智能体情境模拟', 'Multi-agent simulation') }} &nbsp; / &nbsp; ELPIS 3.0
        </div>
        <h1>
          {{ t('预演', 'Rehearsal') }}<br />
          <em>{{ t('和 AI 练习谈判', 'Negotiate with AI') }}</em>
        </h1>
        <p>
          {{
            t(
              '说说你想谈的事，比如加薪。让 AI 分别扮演主管、HR 和总监。你可以点名提问、旁听讨论，再回到同一轮换个说法，对照原话看谁改变了立场。',
              'Describe a conversation, like asking for a raise. AI plays your manager, HR and the director. Ask a question or listen in, then rewind and try a different approach to see whose position changes.',
            )
          }}
        </p>
        <div class="actions">
          <a href="./demo/" class="primary">{{ t('体验加薪谈判', 'Try the salary example') }}<ArrowRight /></a
          ><a href="#start">{{ t('本地运行', 'Run locally') }}<ArrowDown /></a>
        </div>
      </div>
      <Studio :lines="lines" :en="en" />
    </section>
    <section id="features" class="wrap block">
      <div class="label"><i />{{ t('在排练室里', 'Inside the room') }}</div>
      <h2>{{ t('一场谈判，多种可能。', 'One conversation, many paths.') }}</h2>
      <div class="showcase">
        <div class="tabs">
          <button
            v-for="([title, desc], i) in features"
            :key="i"
            :aria-pressed="feature === i"
            @click="feature = i"
          >
            <b>0{{ i + 1 }}</b>
            <div>
              <strong>{{ title }}</strong>
              <p v-if="i === feature">{{ desc }}</p>
            </div>
          </button>
        </div>
        <figure>
          <img :src="features[feature][2]" :alt="features[feature][0]" loading="lazy" />
          <figcaption>{{ t('应用实拍 · 离线合成模式', 'App screenshot · offline mode') }}</figcaption>
        </figure>
      </div>
    </section>
    <section id="start" class="wrap block start">
      <div>
        <div class="label"><i />{{ t('快速开始', 'Quick start') }}</div>
        <h2>{{ t('用自己的场景试一次。', 'Try your own scenario.') }}</h2>
        <p>
          {{
            t(
              '安装 Node.js 22.12+ 和 npm 后运行这些命令。打开',
              'With Node.js 22.12+ and npm installed, run these commands. Open',
            )
          }}
          <a href="http://localhost:8042/">localhost:8042</a
          >{{
            t(
              '，无需密钥即可离线练习。要使用真实模型，请在本机配置 .env 并重启服务。',
              ' to practice offline. To use a live model, configure .env locally and restart.',
            )
          }}
        </p>
        <a :href="repo + t('/blob/main/README.zh-CN.md#模式与隐私', '#models-and-privacy')"
          >{{ t('配置模型与隐私说明', 'Model setup and privacy') }} <ArrowUpRight
        /></a>
        &nbsp;
        <a :href="repo + '/blob/main/docs/live.md'"
          >{{ t('真实模型验收', 'Live model tests') }} <ArrowUpRight
        /></a>
      </div>
      <div class="terminal">
        <div>
          {{ t('终端', 'Terminal')
          }}<button @click="copy" :aria-label="t('复制命令', 'Copy commands')">
            <component :is="copied ? Check : Copy" />
          </button>
        </div>
        <pre>{{ commands }}</pre>
      </div>
    </section>
  </main>
  <main v-else class="wrap example">
    <div class="label">
      <i />{{ t('使用示例', 'Example') }} &nbsp; / &nbsp; {{ t(sample.model, 'Offline simulation') }}
    </div>
    <h1>{{ t('如何开口谈加薪？', 'How do you ask for a raise?') }}</h1>
    <p>
      {{
        t(
          sample.brief,
          'You took over a cross-team project and want a 20% raise. This quarter’s budget is tight. Your director has the final say.',
        )
      }}
    </p>
    <Chat :en="en" />
    <section class="lesson block">
      <h2>{{ t('两种开场，改变了什么？', 'How did the opening lines differ?') }}</h2>
      <p>
        {{
          t(
            'A 里，主管想看接手前后的变化。B 里，主管愿意给一项独立任务，追问复评依据。两条路径都没有批下 20%，人事和总监仍然要求补齐交付证据。',
            'In A the manager asks for a before-and-after comparison. In B they offer an independent assignment and ask how to assess it. Neither route secures 20%. HR and the director still need evidence.',
          )
        }}
      </p>
      <p>
        {{
          t(
            '想试试自己的开场？在本地输入上方情境，点击「加人」邀请决策人。输入 A 的原话并点「问全桌」，再点「重说」，换成 B 的说法。打开对比复盘，看看谁给出了承诺，谁还在等材料。',
            'To rewrite the opening, run the app locally. Enter the scenario, invite the decision maker and ask everyone using A. Rewrite your line using B, then compare the two branches. Who committed, and who still needs evidence?',
          )
        }}
      </p>
      <a class="primary" href="../#start">{{ t('本地运行', 'Run locally') }}<ArrowRight /></a>
    </section>
  </main>
  <footer class="wrap">
    <span>{{ t('预演 · Elpis Rehearsal', 'Elpis Rehearsal') }}</span><a :href="elpis">Elpis 3.0 <ArrowUpRight /></a
    ><a :href="repo">GitHub <ArrowUpRight /></a>
  </footer>
</template>
