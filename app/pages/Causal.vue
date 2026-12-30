<script setup lang="ts">
import { usePlatform } from './platform'
const platform = usePlatform()
const tr = platform.text
import { ref, computed, watch, nextTick, onMounted } from 'vue'
import {
  Workflow,
  ArrowDown,
  ArrowUpRight,
  RotateCcw,
  ChevronRight,
  ChevronLeft,
  MessageCircle,
  Radio,
  ClipboardCheck,
  Clock3,
} from 'lucide-vue-next'
import type { PublicRoom, Insight } from '../modules/room/core'
type Path = PublicRoom['branches'][number]
type Node = Path['graph'][number]
const props = defineProps<{
  path: Path
  label: string
  round: number
  through?: number
  insight?: Insight
  thinking: boolean
  drafting: boolean
  error: string
}>()
defineEmits<{ edit: [number, string?]; retry: [] }>()
const limit = computed(() => props.through ?? props.path.turns.length)
const nodes = computed(() => props.path.graph.filter((n) => n.round <= limit.value))
const anchor = computed(() => nodes.value.find((n) => n.id === props.insight?.focus))
const at = ref(props.round)
const chosen = ref('')
const group = computed(() => nodes.value.filter((n) => n.round === at.value))
const selected = computed(
  () =>
    group.value.find((n) => n.id === chosen.value) ??
    group.value.find((n) => n.kind === 'person') ??
    group.value[0],
)
const parent = computed(() => nodes.value.find((n) => n.id === selected.value.parent))
const children = computed(() => nodes.value.filter((n) => n.parent === selected.value.id))
const icon = (n: Node) =>
  n.kind === 'result' ? ClipboardCheck : n.kind === 'event' ? Radio : n.speech ? MessageCircle : Clock3
const sourceList = ref<HTMLElement>()
async function showSelected() {
  await nextTick()
  const bar = sourceList.value
  const selected = bar?.querySelector<HTMLElement>('.current')
  if (bar && selected)
    bar.scrollLeft += selected.getBoundingClientRect().left - bar.getBoundingClientRect().left - 12
}
watch(selected, showSelected)
onMounted(showSelected)
function focus(n: Node) {
  at.value = n.round
  chosen.value = n.id
}
</script>
<template>
  <h2>
    <Workflow />{{ tr('因果复盘') }} <small>{{ tr('路径') }} {{ tr(label) }}</small>
  </h2>
  <small v-if="through !== undefined" class="savedReview"
    >{{ tr('已存复盘 · 截至第') }} {{ tr(through) }} {{ tr('轮') }}</small
  >
  <p class="explain">{{ tr('选择一个节点，追溯它回应了什么、接下来又发生了什么。') }}</p>
  <div v-if="thinking" class="coach" role="status">
    {{ tr(drafting ? '正在根据当时已知的信息拟写下一句…' : 'AI 正在核对公开记录，寻找值得重试的转折点…') }}
  </div>
  <div v-else-if="error" class="coach" role="alert">
    {{ tr(error) }} <button @click="$emit('retry')">{{ tr('重新分析') }}</button>
  </div>
  <div v-else-if="insight && anchor" class="coach">
    <button @click="focus(anchor)">
      {{ tr('AI 复盘 · 第') }} {{ anchor.round }} {{ tr('轮 ·') }} {{ tr(anchor.title) }} <ArrowUpRight />
    </button>
    <p>{{ tr(insight.summary) }}</p>
    <p>{{ tr('换个说法 「') }}{{ tr(insight.suggestion) }}{{ tr('」') }}</p>
    <button @click="$emit('edit', anchor.round - 1, insight.suggestion)">
      {{ tr('带回第') }} {{ anchor.round }} {{ tr('轮') }} <RotateCcw />
    </button>
  </div>
  <div class="causalPicker">
    <button :aria-label="tr('上一轮')" :disabled="!at" @click="at--"><ChevronLeft /></button>
    <select :aria-label="tr('复盘轮次')" v-model="at">
      <option :value="0">{{ tr('开场') }}</option>
      <option v-for="n in limit" :key="n" :value="n">{{ tr('第') }} {{ n }} {{ tr('轮') }}</option>
    </select>
    <button :aria-label="tr('下一轮')" :disabled="at === limit" @click="at++"><ChevronRight /></button>
    <button class="redo" v-if="at" @click="$emit('edit', at - 1)"><RotateCcw />{{ tr('从这里改写') }}</button>
  </div>
  <div class="causalGrid">
    <div class="sourceList" ref="sourceList">
      <button v-for="n in group" :key="n.id" @click="focus(n)" :class="{ current: n.id === selected.id }">
        <component :is="icon(n)" /><span>{{ tr(n.title) }}</span
        ><ChevronRight />
      </button>
    </div>
    <div class="chain">
      <template v-if="parent">
        <button @click="focus(parent)">
          <span
            ><b>{{ tr(parent.title) }}</b
            ><small>{{ tr(parent.round ? '第 ' + parent.round + ' 轮' : '开场') }} <ArrowUpRight /></small></span
          >{{ tr(parent.text) }}
        </button>
        <div class="connector"><ArrowDown />{{ tr(selected.link) }}</div>
      </template>
      <div class="focusNode">
        <span
          ><b>{{ tr(selected.title) }}</b
          ><small>{{ tr(at ? '第 ' + at + ' 轮' : '开场') }}</small></span
        >{{ tr(selected.text) }}
      </div>
      <div class="outcomes" v-if="children.length">
        <div v-for="n in children" :key="n.id">
          <div class="connector"><ArrowDown />{{ tr(n.link) }}</div>
          <button @click="focus(n)">
            <span
              ><b>{{ tr(n.title) }}</b
              ><small>{{ tr('第') }} {{ n.round }} {{ tr('轮') }} <ArrowUpRight /></small></span
            >{{ tr(n.text) }}
          </button>
        </div>
      </div>
      <p class="explain" v-else>{{ tr('目前没有直接关联的后续事件。') }}</p>
    </div>
  </div>
  <small class="explain">{{
    tr('连线根据本次模拟的回应关系、条件记录与时间推进生成。时间相邻不代表现实因果。')
  }}</small>
</template>
<style scoped>
.coach {
  padding: 12px 16px;
  border-radius: 14px;
  background: var(--mist);
  color: #34334e;
  font-size: 14px;
  line-height: 1.55;
  overflow-wrap: anywhere;
}
.coach p {
  margin: 5px 0;
}
.coach button {
  font-size: 13px;
  color: var(--accent);
  white-space: normal;
  text-align: left;
}
.coach button:last-child {
  background: #ffffff;
  border-radius: 8px;
  padding: 6px 10px;
  margin-top: 5px;
}
.coach svg {
  width: 14px;
  height: 14px;
}
.explain {
  font-size: 13px;
  color: var(--muted);
  margin: 10px 0 14px;
}
.causalPicker,
.sourceList button,
.chain span,
.connector,
.causalPicker button {
  display: flex;
  align-items: center;
  gap: 7px;
}
.causalPicker {
  margin: 16px 0;
}
.causalPicker select,
.causalPicker button {
  padding: 8px;
  border-radius: 9px;
  background: #f6f6fa;
  font-size: 14px;
}
.causalPicker .redo {
  margin-left: auto;
  background: var(--mist);
  padding: 10px 13px;
}
.causalGrid {
  display: grid;
  grid-template-columns: 205px 1fr;
  gap: 20px;
  margin-bottom: 18px;
}
.sourceList button {
  width: 100%;
  justify-content: flex-start;
  text-align: left;
  padding: 13px 10px;
  font-size: 14px;
  border-radius: 10px;
  white-space: normal;
}
.sourceList svg:last-child {
  margin-left: auto;
}
.sourceList .current {
  background: var(--mist);
  color: var(--accent);
}
.chain {
  border-radius: 18px;
  padding: 20px;
  background-color: #f6f6fa;
  background-image: radial-gradient(#d7d3ef 0.7px, transparent 0.9px);
  background-size: 14px 14px;
  display: grid;
  align-content: center;
  overflow-wrap: anywhere;
  min-width: 0;
}
.chain button,
.focusNode {
  display: block;
  text-align: left;
  white-space: normal;
  padding: 14px 17px;
  font-weight: 400;
  font-size: 14px;
  border: 1px solid #d7d3ef;
  background: #ffffff;
  border-radius: 11px;
  width: 100%;
  line-height: 1.6;
}
.chain button:hover {
  border-color: var(--accent);
}
.chain span {
  justify-content: space-between;
  margin-bottom: 5px;
}
.chain small {
  display: flex;
  gap: 3px;
  align-items: center;
  font-size: 12px;
  white-space: nowrap;
}
.chain small svg {
  width: 13px;
}
.focusNode {
  background: #34334e;
  color: white;
  border-color: #34334e;
}
.focusNode small {
  color: #e4e2ff;
}
.focusNode b {
  color: #e4e2ff;
}
.connector {
  font-size: 12px;
  color: var(--accent);
  font-weight: 600;
  padding: 8px 0 8px 19px;
}
.outcomes {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(180px, 100%), 1fr));
  gap: 12px;
}
@media (max-width: 680px) {
  .causalGrid {
    display: block;
  }
  .sourceList {
    display: flex;
    overflow: auto;
    margin-bottom: 10px;
    gap: 5px;
  }
  .sourceList button {
    padding: 9px;
    width: auto;
    white-space: nowrap;
    font-size: 12px;
    background: #f6f6fa;
  }
  .sourceList button svg:last-child {
    display: none;
  }
  .chain {
    padding: 10px;
  }
  .chain button,
  .focusNode {
    padding: 11px 13px;
  }
  .causalPicker .redo {
    padding: 10px;
    font-size: 13px;
  }
}
</style>
