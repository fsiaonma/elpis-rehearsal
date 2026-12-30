<script setup>
import { computed, ref, onUnmounted, watch } from 'vue'
import { Play, Pause, StepForward, StepBack } from 'lucide-vue-next'
import { dialogue, seatsFor } from './dialogue'
import Table from '../app/pages/Table.vue'
import { duration } from '../app/modules/room/gestures'
const props = defineProps({ lines: Array, en: Boolean, example: Boolean })
const emit = defineEmits(['line'])
const index = ref(0),
  cue = ref(1),
  playing = ref(false)
const line = computed(() => {
  const current = props.lines[index.value]
  return { ...current, text: dialogue(current.text, props.en) }
})
const say = (zh, en) => (props.en ? en : zh)
let timer
function stop() {
  clearTimeout(timer)
  playing.value = false
}
function show(n, run = true) {
  stop()
  index.value = (n + props.lines.length) % props.lines.length
  emit('line', index.value)
  cue.value++
  playing.value = run
  if (run)
    timer = setTimeout(
      () => {
        if (index.value + 1 < props.lines.length) show(index.value + 1)
        else stop()
      },
      Math.max(duration(line.value.text), 3300),
    )
}
function toggle() {
  if (playing.value) stop()
  else show(index.value === props.lines.length - 1 ? 0 : index.value)
}
function seat(id) {
  const n = props.lines.findIndex((l) => l.by === id)
  if (n >= 0) show(n)
}
watch(
  () => props.lines,
  () => show(0, !matchMedia('(prefers-reduced-motion:reduce)').matches),
  { immediate: true },
)
onUnmounted(stop)
defineExpose({ show })
</script>
<template>
  <div class="studio">
    <div class="air" aria-hidden="true">
      <div class="sky">
        <span
          v-for="(h, i) in [39, 61, 36, 52, 44, 26, 38, 70, 50, 36, 65, 41, 27, 54, 35, 49]"
          :key="i"
          :style="{ height: h + '%' }"
        ></span>
      </div>
      <div class="sun"></div>
      <div class="frames"></div>
    </div>
    <Table
      :seats="seatsFor(en)"
      :en="en"
      replay
      :selected="[]"
      :line="line"
      :cue="cue"
      :talking="playing"
      :disabled="false"
      @hold="stop"
      @pick="seat"
    />
    <div class="player">
      <button
        @click="toggle"
        class="toggle"
        :aria-label="playing ? say('暂停回放', 'Pause') : say('播放', 'Play')"
      >
        <component :is="playing ? Pause : Play" fill="currentColor" />
      </button>
      <button v-if="example" @click="show(index - 1)" :aria-label="say('上一句', 'Previous')"><StepBack /></button>
      <div class="beats">
        <button
          v-for="(speech, n) in lines"
          :key="n"
          @click="show(n)"
          :aria-pressed="n === index"
          :aria-label="say('播放第 ' + (n + 1) + ' 句', 'Play line ' + (n + 1))"
        >
          <span />
        </button>
      </div>
      <button @click="show(index + 1)" :aria-label="say('下一句', 'Next')"><StepForward /></button>
      <small>{{ say('示例回放', 'Replay') }} &nbsp; {{ index + 1 }} / {{ lines.length }}</small>
    </div>
  </div>
</template>
