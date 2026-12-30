<script setup>
import { ref, computed, watch } from 'vue'
import { ArrowRight, ArrowUpRight, ArrowDown, Copy, Check, AudioLines } from 'lucide-vue-next'
import Studio from './Studio.vue'
import sample from './example.json'
import table from '../docs/screenshots/desktop-replay.png'
import worlds from '../docs/screenshots/desktop-worlds.png'
import cause from '../docs/screenshots/desktop-cause.png'

const props = defineProps({ demo: Boolean })
const repo = 'https://github.com/fsiaonma/elpis-rehearsal'
const home = props.demo ? '../' : './'
const en = ref(false),
  path = ref(0),
  active = ref(0),
  studio = ref(),
  feature = ref(0),
  copied = ref(false)
try {
  en.value = localStorage.getItem('rehearsal-language') === 'en'
} catch {}
const t = (zh, eng) => (en.value ? eng : zh)
watch(
  en,
  () => {
    document.documentElement.lang = t('zh-CN', 'en')
    document.title = props.demo
      ? t('加薪谈判 · 使用示例', 'Asking for a raise') + ' | Elpis Rehearsal'
      : 'Elpis Rehearsal · ' + t('预演', 'Practice difficult conversations')
    try {
      localStorage.setItem('rehearsal-language', t('zh', 'en'))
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
const lines = computed(() => sample.paths[path.value].slice(1))
const person = (id) => sample.seats.find((p) => p.id === id)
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
    <a class="brand" :href="home"><img :src="home + 'icon.svg'" width="34" height="34" alt="" />Elpis Rehearsal</a>
    <nav>
      <a class="wide" :href="home + '#features'">{{ t('功能', 'Features') }}</a
      ><a :href="demo ? home : './demo/'">{{ demo ? t('首页', 'Home') : t('使用示例', 'Example') }}</a
      ><a class="wide" :href="home + '#start'">{{ t('本地运行', 'Quick start') }}</a
      ><a class="wide" :href="repo">GitHub <ArrowUpRight /></a
      ><button class="locale" @click="en = !en">{{ t('EN', '中文') }}</button>
    </nav>
  </header>
  <main v-if="!demo">
    <section class="hero wrap">
      <div>
        <div class="label">
          <i /> {{ t('多智能体情境模拟', 'Multi-agent simulation') }} &nbsp; / &nbsp; ELPIS 3.0
        </div>
        <h1>
          {{ t('重要的对话，', 'Big conversation?') }}<br /><em
            >{{ t('先预演一次', 'Rehearse it')
            }}<svg viewBox="0 0 290 16" preserveAspectRatio="none" aria-hidden="true">
              <path d="M3 14Q156 -5 287 9Q143 4 3 16Z" fill="#ee9d80" /></svg></em
          >{{ t('。', '.') }}
        </h1>
        <p>
          {{
            t(
              '谈加薪、续签合同，或是解释一次延期。让有不同立场的 AI 角色坐到同一张桌前，看看换一种说法，结果会有什么不同。',
              'Ask for a raise, renegotiate a contract or explain a delay. Put AI characters with different priorities at one table and try another way to say it.',
            )
          }}
        </p>
        <div class="actions">
          <a href="./demo/" class="primary">{{ t('体验加薪谈判', 'Try the salary example') }}<ArrowRight /></a
          ><a href="#start">{{ t('本地运行', 'Run locally') }}<ArrowDown /></a>
        </div>
      </div>
      <Studio :lines="lines" :people="sample.seats" :en="en" />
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
        <div class="label"><i />QUICK START</div>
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
        <a :href="repo + '#模式与隐私'"
          >{{ t('配置模型与隐私说明', 'Model setup and privacy') }} <ArrowUpRight
        /></a>
        &nbsp;
        <a :href="repo + '/blob/main/docs/live.md'"
          >{{ t('真实模型验收', 'Live model tests') }} <ArrowUpRight
        /></a>
      </div>
      <div class="terminal">
        <div>
          Terminal<button @click="copy" :aria-label="t('复制命令', 'Copy commands')">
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
    <div class="scenario">
      <div class="stage">
        <Studio ref="studio" :lines="lines" :people="sample.seats" :en="en" example @line="active = $event" />
        <p>
          {{
            t(
              '虚构情境 · 点座位或对话可重播。此页仅回放已生成的内容，不会调用模型。',
              'Fictional example in the original Chinese. Tap a seat or a line to replay. No live requests.',
            )
          }}
        </p>
      </div>
      <div class="script">
        <div class="choices">
          <button
            v-for="(name, i) in [t('直接要结果', 'Ask directly'), t('先定评审', 'Set criteria')]"
            :key="i"
            :aria-pressed="path === i"
            @click="path = i"
          >
            {{ i ? 'B' : 'A' }} · {{ name }}
          </button>
        </div>
        <blockquote>{{ sample.paths[path][0].text }}</blockquote>
        <button
          v-for="(line, i) in lines"
          :key="i"
          :aria-pressed="active === i"
          class="statement"
          @click="studio.show(i)"
        >
          <span>{{ person(line.by).name }} · {{ person(line.by).role }} <AudioLines v-if="active === i" /></span
          >{{ line.text }}
        </button>
      </div>
    </div>
    <section class="lesson block">
      <h2>{{ t('换个说法，改变了什么？', 'What changed?') }}</h2>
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
            '自己试试：在本地输入上方情境，点击「加人」邀请决策人。输入 A 的原话并点「问全桌」，再点「重说」，换成 B 的说法。打开对比复盘，看看谁给出了承诺，谁还在等材料。',
            'Run the app locally. Enter the scenario, invite the decision maker and ask everyone using A. Rewrite your line using B, then compare the two branches. Who committed, and who still needs evidence?',
          )
        }}
      </p>
      <a class="primary" href="../#start">{{ t('本地运行', 'Run locally') }}<ArrowRight /></a>
    </section>
  </main>
  <footer class="wrap">
    <span>Elpis Rehearsal</span><a href="https://github.com/fsiaonma/elpis">Elpis 3.0 <ArrowUpRight /></a
    ><a :href="repo">GitHub <ArrowUpRight /></a>
  </footer>
</template>
