<script setup>
import { computed, ref, shallowRef, nextTick, onMounted } from 'vue'
import { ArrowUp, AudioLines, RotateCcw } from 'lucide-vue-next'
import { create, advance, closedPath } from '../app/modules/room/core'
import { offline } from '../app/modules/room/offline'
import Studio from './Studio.vue'
import { dialogue, engineInput, seatsFor } from './dialogue'
import sample from './example.json'

const props = defineProps({ en: Boolean })
const t = (zh, en) => (props.en ? en : zh)
const all = sample.seats.map((s) => s.id)
const people = computed(() => seatsFor(props.en))
const person = (id) => people.value.find((s) => s.id === id)
const originals = new WeakMap()
const room = shallowRef(),
  studio = ref(),
  log = ref(),
  input = ref()
const path = ref(0),
  active = ref(0),
  group = ref(0),
  busy = ref(false),
  error = ref(false)
const drafts = ref(['', '']),
  targets = ref(['', ''])
const turns = computed(() => room.value?.branches[path.value].turns || [])
const ended = computed(() => closedPath(turns.value))
const messages = computed(() =>
  turns.value
    .filter((turn) => turn.events.length)
    .map((turn) => ({
      text: originals.get(turn) ?? turn.events[0].text,
      opening: !originals.has(turn),
      replies: turn.events.slice(1),
    })),
)
const lines = computed(() => messages.value[group.value]?.replies || [])
const canSend = computed(() => !busy.value && !ended.value && drafts.value[path.value].trim().length > 0)
let initial
// Reconstruct both starting points with the same rules that handle follow-up turns.
onMounted(async () => {
  try {
    let state = await create(sample.brief, 'offline', offline)
    state = await advance(state, { branch: 0, invite: 'guest' }, offline)
    for (const [i, opening] of sample.paths.entries()) {
      state = await advance(
        state,
        { branch: 0, before: i ? 1 : undefined, text: opening[0].text, address: all },
        offline,
      )
    }
    room.value = initial = state
  } catch {
    error.value = true
  }
})
async function latest() {
  group.value = messages.value.findLastIndex((m) => m.replies.length)
  await nextTick()
  if (log.value) log.value.scrollTop = log.value.scrollHeight
}
function choose(i) {
  if (busy.value || path.value === i) return
  error.value = false
  path.value = i
  latest()
}
async function replay(g, i) {
  group.value = g
  await nextTick()
  studio.value.show(i)
}
function reset() {
  const branches = room.value.branches.slice()
  branches[path.value] = initial.branches[path.value]
  room.value = { ...room.value, branches }
  drafts.value[path.value] = ''
  targets.value[path.value] = ''
  error.value = false
  latest()
}
async function send() {
  if (!canSend.value) return
  const branch = path.value
  const target = targets.value[branch]
  const text = drafts.value[branch].trim()
  busy.value = true
  error.value = false
  try {
    room.value = await advance(
      room.value,
      { branch, text: engineInput(text), address: target ? [target] : all },
      offline,
    )
    originals.set(room.value.branches[branch].turns.at(-1), text)
    drafts.value[branch] = ''
    await latest()
    input.value?.focus({ preventScroll: true })
  } catch {
    error.value = true
  } finally {
    busy.value = false
  }
}
function jump() {
  input.value.focus({ preventScroll: true })
  input.value.scrollIntoView({ block: 'center' })
}
function onEnter(e) {
  if (e.isComposing || e.keyCode === 229 || e.shiftKey) return
  e.preventDefault()
  send()
}
</script>

<template>
  <div class="scenario" v-if="room">
    <div class="stage">
      <Studio ref="studio" :lines="lines" :en="en" example @line="active = $event" />
      <p>
        {{
          t(
            '点击座位或发言重播。回复由浏览器内的离线规则生成，刷新后重置。',
            'Tap a seat or message to replay. Replies follow offline rules in your browser. Reloading clears the chat.',
          )
        }}
      </p>
    </div>
    <div class="script">
      <button class="jump" v-if="!ended" @click="jump">{{ t('我来发言', 'Join in') }} ↓</button>
      <div class="choices">
        <button
          v-for="(name, i) in [t('直接要结果', 'Ask directly'), t('先定评审', 'Set criteria')]"
          :key="i"
          :aria-pressed="path === i"
          @click="choose(i)"
        >
          {{ i ? 'B' : 'A' }} · {{ name }}
        </button>
      </div>
      <div class="transcript" ref="log" role="log" :aria-label="t('谈判记录', 'Conversation')" tabindex="0">
        <template v-for="(item, g) in messages" :key="path + '-' + g">
          <blockquote>{{ item.opening ? dialogue(item.text, en) : item.text }}</blockquote>
          <button
            v-for="(line, i) in item.replies"
            :key="i"
            :aria-pressed="group === g && active === i"
            class="statement"
            @click="replay(g, i)"
          >
            <span
              >{{ person(line.by).name }} · {{ person(line.by).role }}
              <AudioLines v-if="group === g && active === i" /></span
            >{{ dialogue(line.text, en) }}
          </button>
        </template>
      </div>
      <form v-if="!ended" class="composer" @submit.prevent="send">
        <textarea
          ref="input"
          v-model="drafts[path]"
          maxlength="600"
          rows="2"
          :aria-label="t('你的发言', 'Your message')"
          :placeholder="
            t('继续谈谈，比如「能先安排职级复核吗？」', 'Try asking “Can we schedule a job-level review?”')
          "
          @keydown.enter="onEnter"
        ></textarea>
        <div class="tools">
          <select v-model="targets[path]" :aria-label="t('指定回应者', 'Who should reply?')">
            <option value="">{{ t('问全桌', 'Ask everyone') }}</option>
            <option v-for="p in people" :key="p.id" :value="p.id">{{ p.role }} · {{ p.name }}</option>
          </select>
          <button type="button" v-if="messages.length > 1" @click="reset" class="reset" :disabled="busy">
            <RotateCcw />{{ t('重来', 'Reset') }}
          </button>
          <button type="submit" :disabled="!canSend" :aria-label="t('发送', 'Send')"><ArrowUp /></button>
        </div>
      </form>
      <div class="finished" v-else>
        {{ t('本次谈判已结束', 'Conversation ended')
        }}<button @click="reset"><RotateCcw />{{ t('重新练习', 'Start over') }}</button>
      </div>
    </div>
  </div>
  <p role="alert" v-if="error">
    {{ t('这次排练未能完成，请重试。', 'Could not complete this rehearsal. Please retry.') }}
  </p>
</template>

<style scoped>
.script {
  min-width: 0;
}
.transcript {
  height: clamp(320px, 44dvh, 470px);
  overflow: auto;
  scrollbar-width: thin;
  scrollbar-color: #d6d3e4 transparent;
  padding: 0 8px 10px 3px;
  margin: 8px -6px 0 -3px;
  overflow-wrap: anywhere;
}
blockquote {
  white-space: pre-wrap;
  width: fit-content;
  max-width: 92%;
  margin-left: auto;
}
.statement {
  font-size: 15px;
  line-height: 1.6;
  padding: 9px 14px;
}
.composer,
.finished {
  margin-top: 12px;
  padding: 14px 16px 12px;
  background: #fff;
  border-radius: 22px;
  border: 1px solid #dedbe9;
  box-shadow: 0 8px 24px #3a305611;
}
.composer:focus-within {
  border-color: #9f94e7;
  box-shadow: 0 5px 25px #6c53bd18;
}
textarea,
select {
  color: inherit;
  font: inherit;
  background: transparent;
  border: none;
}
textarea {
  display: block;
  width: 100%;
  resize: vertical;
  min-height: 52px;
  max-height: 170px;
  line-height: 1.6;
  padding: 0 2px;
  outline: none;
}
textarea::placeholder {
  color: #807e91;
}
.tools,
.finished {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 14px;
  color: var(--grey);
}
.tools {
  margin-top: 8px;
}
select {
  max-width: 56%;
  border-radius: 10px;
  background: #f3f1fd;
  color: var(--purple);
  padding: 6px;
  cursor: pointer;
  margin-right: auto;
}
.tools button[type='submit'] {
  background: var(--purple);
  color: white;
  border-radius: 50%;
  height: 38px;
  width: 38px;
  flex: none;
  font-size: 21px;
}
.tools button:disabled {
  opacity: 0.46;
  cursor: default;
}
.finished {
  justify-content: space-between;
}
.finished button {
  color: var(--purple);
}
@media (max-width: 560px) {
  .transcript {
    height: 295px;
  }
  .composer {
    padding: 12px;
  }
  .tools {
    font-size: 13px;
    gap: 6px;
  }
  .reset {
    gap: 3px;
  }
}

.jump {
  display: none;
}
@media (max-width: 950px) {
  .jump {
    display: flex;
    margin: 0 auto 12px;
    font-size: 14px;
    color: var(--purple);
    font-weight: 600;
    padding: 6px 20px;
    border-radius: 18px;
    background: #eeeafb;
  }
}
@media (min-width: 951px) and (max-height: 865px) {
  .transcript {
    height: clamp(245px, calc(100dvh - 475px), 370px);
  }
}
@media (min-width: 951px) {
  .transcript:lang(en) {
    height: clamp(260px, calc(100dvh - 435px), 485px);
  }
}
</style>
