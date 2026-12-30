<script setup lang="ts">
import { usePlatform } from './platform'
const platform = usePlatform()
const tr = platform.text
import { computed, ref } from 'vue'
import {
  GitFork,
  ArrowRight,
  ArrowDown,
  GitCompare,
  Compass,
  LoaderCircle,
  Radio,
  Lightbulb,
  Route,
} from 'lucide-vue-next'
import type { PublicRoom } from '../modules/room/core'
const props = defineProps<{
  room: PublicRoom
  branch: number
  initial: number
  batch?: number
  busy: boolean
  progress: string
  error: string
}>()
defineEmits<{ run: [number]; choose: [number]; compare: [number, number]; reset: []; stop: [] }>()
const origin = ref(props.initial)
const canvas = ref<HTMLElement>()
function jump(index: number) {
  const container = canvas.value
  if (!container) return
  const card = container.children[index] as HTMLElement
  container.scrollTo({
    left: card.offsetLeft - (container.children[0] as HTMLElement).offsetLeft,
    behavior: 'smooth',
  })
}
const root = computed(() => props.room.branches[props.branch])
const routes = computed(() =>
  props.room.branches.map((b, id) => ({ ...b, id })).filter((b) => b.batch === props.batch),
)
const letter = (n: number) => String.fromCharCode(65 + n)
const names = (by: string, idx: number) =>
  by === 'me'
    ? '代演'
    : by === 'guest'
      ? props.room.branches[idx].world.guest?.name
      : by === 'left' || by === 'right'
        ? props.room.scene[by].name
        : props.room.branches[idx].world.members.find((m) => m.id === by)?.name
const list = ['摆出依据', '交换条件', '探问边界']
const descriptions = ['把可核实的事实带上桌', '用一项让步换取另一项条件', '先问清限制与决策权限']
const left = ref(0),
  right = ref(1)
</script>
<template>
  <h2><GitFork />{{ tr('平行推演') }}</h2>
  <template v-if="batch === undefined">
    <p class="caption">
      {{ tr('从同一时刻出发，让') }}{{ tr(room.mode === 'offline' ? '离线规则' : '策略代理')
      }}{{ tr('替你尝试三种说法，再旁听一轮。你可以接管任一路径。') }}
    </p>
    <label class="chooseOrigin"
      ><Compass />{{ tr('起点 · 路径') }} {{ letter(branch) }}
      <select :aria-label="tr('推演起点')" v-model="origin" :disabled="busy">
        <option v-for="(_, n) in root.turns" :key="n" :value="n">
          {{ tr('第') }} {{ n + 1 }} {{ tr('轮之前') }}
        </option>
        <option v-if="!root.turns.at(-1)?.end" :value="root.turns.length">
          {{ tr('此刻 · 已完成') }} {{ root.turns.length }} {{ tr('轮') }}
        </option>
      </select>
    </label>
    <div class="fan">
      <svg viewBox="0 0 600 45" preserveAspectRatio="none">
        <path d="M300 0V45M300 0Q300 18 280 18H120Q100 18 100 45M300 0Q300 18 320 18H480Q500 18 500 45" />
      </svg>
    </div>
    <div class="cards">
      <section v-for="(item, i) in list" :key="item">
        <b
          ><em>{{ letter(room.branches.length + i) }}</em
          >{{ tr(item) }}</b
        >
        <p>{{ tr(descriptions[i]) }}</p>
      </section>
    </div>
    <small class="caption"
      >{{
        tr(
          room.mode === 'offline'
            ? '本次使用合成规则，不会向外发送对话。'
            : '本次最多调用 19 次模型，格式异常时最多额外重试 3 次。',
        )
      }}{{ tr('原路径保持不变。') }}</small
    >
    <div class="error" v-if="error" role="alert">{{ tr(error) }}</div>
    <div class="act">
      <button v-if="busy" @click="$emit('stop')">{{ tr('取消推演') }}</button>
      <button class="primary" :disabled="busy" @click="$emit('run', origin)">
        <LoaderCircle class="spin" v-if="busy" /><GitFork v-else />{{
          tr(busy ? progress || '三条路径推演中…' : error ? '重试推演' : '推演三条路径')
        }}
      </button>
    </div>
  </template>
  <template v-else>
    <p class="caption">
      {{ tr('路径') }} {{ letter(routes[0].parent!) }} {{ tr('· 从第') }} {{ tr(routes[0].from + 1) }}
      {{ tr('轮开始分叉 ·') }} {{ tr(room.mode === 'live' ? '模型代演' : '离线合成') }}
    </p>
    <div class="startNode">
      <Route />{{ tr(routes[0].from === 0 ? room.scene.opening : '共同经历了 ' + routes[0].from + ' 轮') }}
    </div>
    <div class="fan">
      <svg viewBox="0 0 600 45" preserveAspectRatio="none">
        <path d="M300 0V45M300 0Q300 18 280 18H120Q100 18 100 45M300 0Q300 18 320 18H480Q500 18 500 45" />
      </svg>
    </div>
    <div class="jump">
      <button v-for="(b, k) in routes" :key="k" @click="jump(k)">{{ letter(b.id) }} {{ tr(b.strategy) }}</button>
    </div>
    <div class="cards" ref="canvas">
      <section v-for="b in routes" :key="b.id">
        <b
          ><em>{{ letter(b.id) }}</em
          >{{ tr(b.strategy) }}</b
        >
        <p class="move">{{ tr(b.turns[b.from].events[0].text) }}</p>
        <ArrowDown />
        <div
          class="note"
          v-for="s in b.world.shifts.filter((x) => x.round > b.from && x.round <= b.from + 2)"
          :key="s.code"
        >
          <Radio />{{ tr(s.title) }}
        </div>
        <div v-for="(t, i) in b.turns.slice(b.from, b.from + 2)" :key="i" class="step">
          <small
            >{{ tr('第') }} {{ tr(b.from + i + 1) }} {{ tr('轮 ·') }} {{ tr(i ? '自主协商' : '现场回应') }}</small
          >
          <p v-for="e in t.events.filter((e) => e.by !== 'me')" :key="e.id">
            <strong>{{ tr(names(e.by, b.id)) }}</strong>　{{ tr(e.text) }}
          </p>
          <p class="clue" v-for="d in t.discoveries" :key="d.by"><Lightbulb />{{ tr(d.text) }}</p>
        </div>
        <button @click="$emit('choose', b.id)">{{ tr('接管路径') }} {{ letter(b.id) }}<ArrowRight /></button>
      </section>
    </div>
    <div class="compareBar">
      <button @click="$emit('reset')">{{ tr('换个起点') }}</button>
      <select :aria-label="tr('左侧路径')" v-model="left">
        <option v-for="(b, i) in routes" :value="i" :key="i">{{ letter(b.id) }} · {{ tr(b.strategy) }}</option>
      </select>
      <span>{{ tr('和') }}</span>
      <select :aria-label="tr('右侧路径')" v-model="right">
        <option v-for="(b, i) in routes" :value="i" :key="i">{{ letter(b.id) }} · {{ tr(b.strategy) }}</option>
      </select>
      <button
        class="primary"
        :disabled="left === right || busy"
        @click="$emit('compare', routes[left].id, routes[right].id)"
      >
        <GitCompare />{{ tr('比较两条') }}
      </button>
    </div>
  </template>
</template>
<style scoped>
.jump {
  display: none;
}
@media (max-width: 720px) {
  .jump {
    display: flex;
    gap: 5px;
    justify-content: space-between;
    margin-bottom: 8px;
  }
  .jump button {
    background: var(--mist);
    border-radius: 6px;
    padding: 6px 7px;
    font-size: 12px;
  }
  .jump button:nth-child(2) {
    background: #eef5fa;
  }
  .jump button:nth-child(3) {
    background: #fcf3ef;
  }
}
@media (max-width: 365px) {
  .jump button {
    padding: 6px 3px;
    font-size: 11px;
  }
}
.caption {
  display: block;
  color: var(--muted);
  margin: 10px 0 20px;
  font-size: 14px;
}
.chooseOrigin,
.startNode,
.cards b,
.act,
.compareBar,
.note,
.clue {
  display: flex;
  align-items: center;
  gap: 9px;
}
.chooseOrigin,
.startNode {
  padding: 14px 20px;
  border-radius: 14px;
  background: #f6f6fa;
  justify-content: center;
  flex-wrap: wrap;
  font-size: 14px;
}
.startNode {
  background: var(--ink);
  color: white;
  width: fit-content;
  margin: auto;
}
.startNode svg {
  color: var(--sun);
}
select {
  background: white;
  padding: 7px 12px;
  border-radius: 9px;
  border: 1px solid var(--line);
  font-size: 14px;
}
.fan {
  height: 42px;
}
.fan svg {
  width: 100%;
  height: 100%;
  stroke: #bcb9dc;
  stroke-width: 1.6;
  fill: none;
}
.cards {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}
.cards section {
  background: var(--mist);
  --h: #d7d3ef;
  border-radius: 16px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  overflow-wrap: anywhere;
  font-size: 14px;
  align-items: flex-start;
}
.cards section:nth-child(2) {
  background: #eef5fa;
  --h: #c4dff5;
}
.cards section:nth-child(3) {
  background: #fcf3ef;
  --h: #f5d4c4;
}
.cards em {
  font: 700 14px/30px system-ui;
  text-align: center;
  width: 30px;
  background: var(--h);
  border-radius: 50%;
}
.cards b {
  font-size: 16px;
}
.cards button {
  margin-top: auto;
  width: 100%;
  padding: 10px;
  background: #ffffffbd;
  border-radius: 9px;
}
.cards strong {
  font-weight: 650;
}
.cards .step {
  display: grid;
  gap: 6px;
}
.step small {
  font-size: 12px;
  border-top: 1px dashed #24383240;
  padding-top: 8px;
}
.step .clue,
.note {
  color: var(--accent);
  font-size: 13px;
  align-items: flex-start;
}
.move {
  font-weight: 550;
}
.act,
.compareBar {
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 14px;
  margin-top: 20px;
}
.compareBar > button:first-child {
  margin-right: auto;
  font-size: 14px;
}
@media (max-width: 720px) {
  .cards {
    display: flex;
    overflow: auto;
    scroll-snap-type: x mandatory;
    padding-bottom: 10px;
  }
  .cards section {
    min-width: 89%;
    scroll-snap-align: start;
  }
  .compareBar {
    gap: 6px;
    justify-content: space-between;
  }
  .compareBar select {
    padding: 5px;
    font-size: 13px;
  }
  .compareBar button:first-child {
    order: 2;
  }
  .compareBar button.primary {
    order: 3;
    font-size: 13px;
  }
  .fan {
    height: 15px;
  }
  .fan svg {
    display: none;
  }
  .caption {
    font-size: 13px;
  }
  .chooseOrigin {
    padding: 10px;
  }
}
</style>
