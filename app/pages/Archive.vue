<script setup lang="ts">
import { usePlatform } from './platform'
const platform = usePlatform()
const tr = platform.text
import { computed, ref } from 'vue'
import {
  Archive,
  History,
  ArrowRight,
  GitFork,
  GitCompare,
  Workflow,
  X,
  LockKeyhole,
  ChevronLeft,
  Search,
  LoaderCircle,
} from 'lucide-vue-next'
import type { HistoryItem, Point } from '../modules/room/archive'
const props = defineProps<{
  items: HistoryItem[]
  unreadable: number
  active?: string
  branch: number
  busy: boolean
  error: string
  hasDraft: boolean
}>()
defineEmits<{ close: []; retry: []; resume: [id: string, branch: number, point?: Point] }>()
const selected = ref(props.active || props.items[0]?.id)
const detail = ref(false)
function selectRoom(id: string) {
  selected.value = id
  detail.value = true
}
const query = ref('')
const filtered = computed(() =>
  props.items.filter((x) => tr(x.title).toLowerCase().includes(query.value.trim().toLowerCase())),
)
const item = computed(() => filtered.value.find((x) => x.id === selected.value) ?? filtered.value[0])
const letter = (i: number) => String.fromCharCode(65 + i)
const date = (t: number) =>
  new Intl.DateTimeFormat(platform.english?.value ? 'en' : 'zh-CN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(t)
const active = computed(() => (item.value?.id === props.active ? props.branch : item.value?.active))
</script>
<template>
  <div class="overlay" @click.self="!busy && $emit('close')">
    <article role="dialog" aria-modal="true" :aria-label="tr('历史排练')" class="library" :class="{ detail }">
      <div class="top">
        <h2><History />{{ tr('历史排练') }}</h2>
        <button class="icon" :aria-label="tr('关闭历史')" :disabled="busy" @click="$emit('close')"><X /></button>
      </div>
      <p v-if="error" class="error" role="alert">
        {{ tr(error) }}<button @click="$emit('retry')">{{ tr('重试') }}</button>
      </p>
      <p v-if="unreadable" role="alert">{{ tr(unreadable) }} {{ tr('份记录暂时无法读取，原文件已保留。') }}</p>
      <div class="empty" v-if="!items.length">
        <Archive /><b>{{ tr('还没有排练记录') }}</b>
        <p>{{ tr('进入排练室后，已提交的对话、分支和复盘会自动保存在本机。') }}</p>
      </div>
      <div class="shelves" v-else>
        <div class="titles">
          <label
            ><Search /><input v-model="query" :placeholder="tr('搜索排练标题')" :aria-label="tr('搜索排练标题')"
          /></label>
          <small v-if="!filtered.length">{{ tr('没有匹配的排练') }}</small>
          <button
            v-for="it in filtered"
            :key="it.id"
            :class="{ selected: item?.id === it.id }"
            :disabled="busy"
            @click="selectRoom(it.id)"
          >
            <b>{{ tr(it.title) }}</b>
            <small
              >{{ tr(it.mode === 'live' ? '真实模型' : '离线合成') }} · {{ it.branches.length }}
              {{ tr('条路径 ·') }} {{ it.reviews.length }} {{ tr('份复盘') }}</small
            >
            <small>{{ date(it.updated) }}</small>
          </button>
        </div>
        <div v-if="item" class="record">
          <button class="back" @click="detail = false"><ChevronLeft />{{ tr('全部排练') }}</button>
          <h3>{{ tr(item.title) }}</h3>
          <p v-if="hasDraft" class="warn">{{ tr('切换排练将清空未发送的草稿。') }}</p>
          <p>{{ tr('选择路径回到现场。已收场的路径可以从任一轮改写。') }}</p>
          <h4><GitFork />{{ tr('排练路径') }}</h4>
          <button
            class="route"
            v-for="(b, i) in item.branches"
            :key="i"
            :disabled="busy"
            :class="{ here: i === active }"
            :aria-label="tr('打开路径 ' + letter(i))"
            @click="$emit('resume', item.id, i)"
          >
            <em>{{ letter(i) }}</em>
            <span
              ><b>{{
                tr(
                  b.strategy ||
                    (b.parent === null ? '原路径' : '从 ' + letter(b.parent) + ' 第 ' + (b.from + 1) + ' 轮改写'),
                )
              }}</b>
              <small
                >{{ tr(b.count) }} {{ tr('轮 ·') }} {{ tr(b.ended ? '已收场' : '可继续')
                }}{{ tr(i === active ? (item.id === props.active ? ' · 当前' : ' · 上次停留') : '') }}</small
              >
              <small class="excerpt">{{ tr(b.preview) }}</small></span
            ><ArrowRight />
          </button>
          <h4><Workflow />{{ tr('已存复盘') }}</h4>
          <small v-if="!item.reviews.length">{{
            tr('打开因果图可查看每轮变化。生成的 AI 分析和路径对比会收在这里。')
          }}</small>
          <button
            v-for="r in item.reviews"
            :key="[r.branch, r.other, r.through, r.otherThrough].join('-')"
            class="report"
            :disabled="busy"
            @click="$emit('resume', item.id, r.other ?? r.branch, r)"
          >
            <component :is="r.other === undefined ? Workflow : GitCompare" />
            <span
              ><b v-if="r.other === undefined"
                >{{ tr('路径') }} {{ letter(r.branch) }} {{ tr('· 第') }} {{ r.through }}
                {{ tr('轮后 · 因果复盘') }}</b
              >
              <b v-else
                >{{ letter(r.branch) }}（{{ r.through }} {{ tr('轮）与') }} {{ letter(r.other) }}（{{
                  tr(r.otherThrough)
                }}
                {{ tr('轮）· 对比复盘') }}</b
              >
              <small>{{ tr(r.model) }} · {{ date(r.date) }}</small></span
            ><ArrowRight />
          </button>
        </div>
      </div>
      <div class="privacy">
        <LoaderCircle v-if="busy" class="spin" /><LockKeyhole v-else />{{
          tr('本机加密保存 · 同一浏览器可恢复。清除本站 Cookie 后将无法读取。')
        }}
      </div>
    </article>
  </div>
</template>
<style scoped>
.library {
  padding: 0;
  display: flex;
  flex-direction: column;
  width: min(890px, 100%);
  overflow: hidden;
  max-height: 90svh;
}
.top,
.privacy,
h4,
.titles label {
  display: flex;
  align-items: center;
  gap: 8px;
}
.top {
  justify-content: space-between;
  padding: 18px 24px;
  border-bottom: 1px solid var(--line);
}
h2 {
  font-size: 20px;
}
.shelves {
  display: grid;
  grid-template-columns: 270px minmax(0, 1fr);
  min-height: 0;
  height: min(590px, 68svh);
}
.titles,
.record {
  overflow-y: auto;
  min-width: 0;
  overscroll-behavior: contain;
  padding: 18px;
}
.titles {
  background: #f6f6fa;
  border-right: 1px solid var(--line);
}
.titles label {
  padding: 8px 12px;
  border-radius: 12px;
  background: #ffffff;
  border: 1px solid var(--line);
  margin-bottom: 12px;
}
input {
  min-width: 0;
  width: 100%;
  background: none;
  border: 0;
  font: inherit;
  font-size: 14px;
  color: inherit;
}
.titles button,
.route,
.report {
  width: 100%;
  border: 1px solid transparent;
  text-align: left;
  white-space: normal;
  overflow-wrap: anywhere;
  border-radius: 13px;
  padding: 12px;
  margin-bottom: 6px;
}
.titles button {
  display: block;
}
.titles button:hover,
.report:hover,
.route:hover {
  background: var(--mist);
  border-color: #d7d3ef;
}
.titles button.selected {
  background: #34334e;
  color: white;
}
.titles button.selected small {
  color: #e4e2ff;
}
small {
  font-weight: 400;
  line-height: 1.5;
  margin-top: 2px;
  font-size: 12px;
}
h3 {
  font-size: 19px;
  overflow-wrap: anywhere;
}
h4 {
  font-size: 14px;
  margin: 17px 0 8px;
  color: var(--accent);
}
.record {
  padding: 22px 26px;
}
.record p,
.privacy,
.empty p {
  color: var(--muted);
  font-size: 13px;
}
.record .warn {
  color: #935120;
}
.route,
.report {
  border-color: var(--line);
  gap: 13px;
  font-size: 14px;
  justify-content: flex-start;
}
.route.here {
  background: var(--mist);
  border-color: #d7d3ef;
}
.route em {
  font: 700 15px/32px system-ui;
  background: #d7d3ef;
  width: 32px;
  text-align: center;
  flex: none;
  border-radius: 10px;
}
.route span,
.report span {
  min-width: 0;
  flex: 1;
}
.excerpt {
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow: hidden;
}
.report {
  background: #f6f6fa;
}
.back {
  display: none;
}
.privacy {
  border-top: 1px solid var(--line);
  padding: 14px 24px;
  font-size: 12px;
}
.empty {
  padding: 55px 25px;
  text-align: center;
}
.empty b {
  display: block;
  margin: 10px 0;
}
.empty svg {
  width: 40px;
  height: 40px;
  color: var(--accent);
}
@media (max-width: 680px) {
  .shelves {
    display: flex;
    height: 66svh;
  }
  .top,
  .privacy,
  .titles,
  .record {
    padding: 13px 15px;
  }
  .record,
  .titles {
    width: 100%;
  }
  .record,
  .detail .titles {
    display: none;
  }
  .detail .record {
    display: block;
  }
  .back {
    display: flex;
    color: var(--accent);
    font-size: 13px;
    margin-bottom: 12px;
  }
  .route,
  .report {
    padding: 10px;
    gap: 8px;
  }
  .privacy {
    font-size: 11px;
  }
}
</style>
