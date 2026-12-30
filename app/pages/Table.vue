<script setup lang="ts">
import { computed } from 'vue'
import { directions, type PublicLine } from '../modules/room/gestures'
import Delegate from './Delegate.vue'
import type { Seat } from '../modules/room/core'
const props = defineProps<{
  seats: { id: Seat; name: string; role: string }[]
  selected: Seat[]
  line?: PublicLine
  cue: number
  talking: boolean
  disabled: boolean
  en?: boolean
  replay?: boolean
}>()
defineEmits<{ pick: [Seat]; hold: [] }>()
const active = computed(() => props.line?.by)
const speech = computed(() => props.line?.text)
const poses = computed(() => directions(props.seats, props.line))
const layout = computed(() => {
  const n = props.seats.length,
    step = n === 2 ? 39 : 96 / n
  return props.seats.map((s, i) => {
    const x = (i - (n - 1) / 2) * step
    const arc = x * x * 0.0066
    return {
      ...s,
      flip: x > 0,
      // The edge seats sit lower on the ellipse. Narrow seats also scale the portrait down.
      tail: { '--x': 50 + x + '%', '--drop': 'calc(' + arc + 'cqh + max(0px, 55cqh - ' + step + 'cqw))' },
      style: { '--x': 50 + x + '%', '--arc': arc + '%', '--span': step + '%' },
    }
  })
})
const speaker = computed(() => layout.value.find((p) => p.id === active.value))
</script>
<template>
  <div
    class="seats"
    role="group"
    :aria-label="
      replay
        ? en
          ? 'Replay a speaker at the table'
          : '谈判桌，点击座位重播'
        : en
          ? 'Select speakers at the table'
          : '谈判桌，点击座位点名'
    "
    :class="{ crowded: layout.length > 4 }"
  >
    <div
      v-if="speaker && speech"
      :key="speaker.id + speech"
      class="speechBubble"
      :style="speaker.tail"
      :data-speaker="speaker.id"
      role="status"
      :aria-label="en ? 'Speaking: ' + speaker.name : speaker.name + '的发言'"
      @wheel="$emit('hold')"
      @touchstart="$emit('hold')"
    >
      <div class="words">{{ speech }}</div>
      <svg class="tail" viewBox="0 0 28 18" preserveAspectRatio="none">
        <path d="M0 0H28C19 0 18 12 14 18C10 12 9 0 0 0Z" fill="white" />
      </svg>
    </div>
    <div class="horizon" aria-hidden="true"></div>
    <div class="surface" aria-hidden="true">
      <svg viewBox="0 0 760 155" preserveAspectRatio="none">
        <defs>
          <linearGradient id="rim" x2="1" y2=".2">
            <stop stop-color="#727389" />
            <stop offset=".23" stop-color="#383a51" />
            <stop offset=".75" stop-color="#252638" />
            <stop offset="1" stop-color="#454663" />
          </linearGradient>
          <linearGradient id="desk" x2=".08" y2="1">
            <stop stop-color="#777c99" />
            <stop offset=".48" stop-color="#50546e" />
            <stop offset="1" stop-color="#393d57" />
          </linearGradient>
          <linearGradient id="shine">
            <stop stop-color="white" stop-opacity=".12" />
            <stop offset=".44" stop-color="white" stop-opacity=".28" />
            <stop offset="1" stop-color="white" stop-opacity=".02" />
          </linearGradient>
        </defs>
        <ellipse cx="380" cy="82" rx="374" ry="71" fill="url(#rim)" />
        <ellipse cx="380" cy="73" rx="374" ry="70" fill="url(#desk)" stroke="#9399ae" stroke-width="1.5" />
        <ellipse cx="380" cy="72" rx="361" ry="66" stroke="#e4c7a1" stroke-opacity=".58" fill="none" />
        <path
          d="M233 10Q308 1 383 5L230 136L141 125Z M402 4L447 6L296 140L254 137Z"
          fill="url(#shine)"
          opacity=".26"
        />
        <ellipse cx="380" cy="90" rx="86" ry="14" fill="#272b4066" />
        <ellipse cx="380" cy="87" rx="74" ry="12" fill="#393c53" stroke="#8990a5" />
        <ellipse cx="380" cy="85" rx="52" ry="7" fill="#23263c" stroke="#151828" />
        <path d="M354 85H406" stroke="#c6ceea" stroke-width="2" stroke-linecap="round" />
        <g transform="translate(211 92) skewX(-41) rotate(5)">
          <rect width="101" height="31" rx="3" fill="#292a3f" y="3" />
          <rect width="101" height="30" rx="2" fill="#fff6e8" />
          <path
            d="M49 2V28 M7 7H40 M7 11H34 M7 15H39 M55 7H88 M55 11H91 M55 15H81"
            stroke="#aaa09c"
            stroke-width="1.1"
          />
          <path d="M80 2L74 25" stroke-width="4" stroke="#b29969" />
        </g>
        <g transform="translate(545 91)">
          <ellipse rx="32" ry="8" cy="12" fill="#171c3340" />
          <path d="M11 -4Q36 -7 25 4L13 7" stroke="#faf5f1" fill="none" stroke-width="4" />
          <path d="M-19 -9L-14 9Q0 16 14 9L19 -9" fill="#dfdce4" />
          <ellipse cy="-9" rx="19" ry="6" fill="white" />
          <ellipse cy="-8" rx="16" ry="4" fill="#6d4632" />
        </g>
      </svg>
      <span class="mySeat" :class="{ lit: active === 'me' }">{{ en ? 'Me' : '我' }}</span>
    </div>
    <button
      v-for="(p, i) in layout"
      :key="p.id"
      class="seat"
      :class="[p.id, { lit: p.id === active, picked: selected.includes(p.id) }]"
      :disabled="disabled"
      :aria-label="(replay ? (en ? 'Replay ' : '重播') : en ? 'Select ' : '点名') + p.name + ' · ' + p.role"
      :aria-pressed="selected.includes(p.id)"
      :style="p.style"
      :title="p.name + ' · ' + p.role"
      @click="$emit('pick', p.id)"
    >
      <span class="figure">
        <Delegate
          :id="p.id"
          :flip="p.flip"
          :pose="poses[i]"
          :text="speech"
          :cue="talking ? String(cue) : undefined"
          :talk="talking && p.id === active"
        />
        <span class="number" v-if="selected.includes(p.id)">{{ selected.indexOf(p.id) + 1 }}</span>
      </span>
      <span class="nameplate">
        <b>{{ p.name }}</b><span v-if="p.name !== p.role">{{ p.role }}</span>
      </span>
    </button>
  </div>
</template>
<style scoped>
.seats {
  position: relative;
  isolation: isolate;
  flex: none;
  height: clamp(176px, 29dvh, 286px);
  width: 100%;
  margin: 115px auto 0;
  container-type: size;
}

.speechBubble {
  position: absolute;
  left: var(--x);
  transform: translateX(calc(-1 * var(--x)));
  bottom: calc(100% + 15px - min(10px, var(--drop)));
  width: max-content;
  min-width: min(120px, 100%);
  max-width: min(478px, calc(100% - 12px));
  background: white;
  border-radius: 20px;
  padding: 10px 6px;
  z-index: 4;
  filter: drop-shadow(0 1px 1px #37356320) drop-shadow(0 6px 12px #39327812);
}
.words {
  padding: 0 12px;
  overflow-y: auto;
  overscroll-behavior: contain;
  max-height: 4.65em;
  font-size: 16px;
  line-height: 1.55;
  color: #303047;
  scrollbar-width: thin;
  scrollbar-color: #cbc9df transparent;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
  text-align: start;
}
.tail {
  position: absolute;
  left: clamp(14px, var(--x), 100% - 14px);
  top: calc(100% - 1px);
  transform: translateX(-50%);
  width: 23px;
  height: calc(14px + clamp(0px, var(--drop) - 10px, 28px));
  pointer-events: none;
}
@media (prefers-reduced-motion: no-preference) {
  .speechBubble {
    animation: reply-in 0.2s ease-out;
  }
  @keyframes reply-in {
    from {
      opacity: 0.2;
      translate: 0 4px;
    }
  }
}
.horizon {
  position: absolute;
  inset: 0 0 15%;
  background:
    radial-gradient(ellipse at 36% 45%, #d8ddff7d, transparent 58%),
    radial-gradient(ellipse at 74% 45%, #f9d6bb70, transparent 50%);
  mask-image: radial-gradient(ellipse closest-side, #000 56%, transparent);
}
.surface {
  position: absolute;
  z-index: 2;
  inset: 51% 0 2%;
  pointer-events: none;
  filter: drop-shadow(0 12px 8px #2424391c);
}
.surface svg {
  width: 100%;
  height: 100%;
  display: block;
}
.mySeat {
  position: absolute;
  left: 50%;
  top: 78%;
  transform: translate(-50%, -50%);
  font-size: 12px;
  background: #fffdf6;
  color: #373747;
  border-bottom: 3px solid #b1a698;
  border-radius: 3px;
  padding: 0 20px;
  line-height: 1.65;
  box-shadow: 0 4px 5px #0003;
}
.mySeat.lit {
  background: #e0dfff;
}
.seat {
  position: absolute;
  top: calc(2% + var(--arc));
  left: calc(var(--x) - var(--span) / 2);
  width: var(--span);
  height: calc(55% + 46px);
  padding: 0;
  gap: 0;
  flex-direction: column;
  justify-content: flex-start;
  outline-offset: -2px;
  transform: none !important;
}
.seat:disabled {
  opacity: 1;
}
.figure {
  position: relative;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  width: min(100%, 55cqh);
  height: 55cqh;
  flex: none;
}
.figure:before {
  content: '';
  position: absolute;
  inset: 12% 7% 0;
  border-radius: 50%;
  background: #afadff4d;
  opacity: 0;
  box-shadow: 0 0 18px 9px #b0adff41;
}
.lit .figure:before,
.picked .figure:before {
  opacity: 1;
}
.figure svg {
  height: auto;
  max-height: 100%;
  position: relative;
}
.seat:hover:enabled svg,
.seat.picked svg {
  transform: translateY(-3px);
}
.nameplate {
  z-index: 3;
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  max-width: calc(100% - 3px);
  min-width: min(86px, 93%);
  padding: 4px 9px;
  background: #34384fd9;
  border-radius: 10px;
  color: white;
  font-size: 14px;
  border: 1px solid #ffffff38;
  line-height: 1.42;
  box-shadow: 0 5px 12px #181a2e23;
}
.nameplate > * {
  max-width: 100%;
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow: hidden;
}
.nameplate span {
  font-size: 11px;
  color: #e1e2f1;
}
.lit .nameplate,
.picked .nameplate {
  background: #fcfcff;
  color: #423791;
}
.lit .nameplate span,
.picked .nameplate span {
  color: #625993;
}
.lit .nameplate:before {
  content: '';
  position: absolute;
  top: -4px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #8d79ff;
  box-shadow: 0 0 0 3px #e2dcff;
}
.number {
  position: absolute;
  right: 7%;
  top: 26%;
  background: #6353c7;
  color: white;
  box-shadow: 0 0 0 3px white;
  border-radius: 50%;
  font-size: 13px;
  line-height: 23px;
  width: 23px;
}
@media (max-width: 700px) {
  .seats {
    width: calc(100% + 16px);
    margin: 105px -8px 0;
    height: clamp(148px, 23dvh, 210px);
  }
  .speechBubble {
    border-radius: 17px;
    padding: 9px 4px;
  }
  .words {
    font-size: 15px;
    padding: 0 10px;
  }
  .seats.crowded {
    height: clamp(146px, 22dvh, 192px);
  }
  .nameplate {
    padding: 3px 4px;
    font-size: 13px;
    border-radius: 7px;
  }
  .nameplate span {
    font-size: 10px;
  }
  .mySeat {
    padding: 0 12px;
    font-size: 10px;
  }
  .number {
    line-height: 18px;
    width: 18px;
    font-size: 11px;
    right: 0;
    top: 36%;
  }
}
@media (max-height: 680px) {
  .seats,
  .seats.crowded {
    height: 128px;
    margin-top: 72px;
  }
  .speechBubble {
    padding: 7px 4px;
  }
  .words {
    font-size: 14px;
    max-height: 3.1em;
  }
  .nameplate span {
    display: none;
  }
}
@media (max-height: 510px) {
  .seats,
  .seats.crowded {
    height: 92px;
    margin-top: 54px;
  }
  .words {
    font-size: 13px;
    max-height: 1.55em;
  }
  .mySeat {
    display: none;
  }
  .seat {
    height: 90%;
  }
  .nameplate {
    padding: 2px 4px;
    font-size: 11px;
  }
}

@media (min-width: 1100px) and (min-height: 580px) {
  .seats,
  .seats.crowded {
    height: clamp(226px, 35dvh, 350px);
    margin-top: 120px;
  }
  .words {
    font-size: 17px;
    max-height: 4.65em;
  }
  .speechBubble {
    max-width: min(448px, calc(100% - 12px));
  }
}
@media (max-width: 1099px) and (min-height: 681px) {
  .seats,
  .seats.crowded {
    height: clamp(155px, 22dvh, 230px);
    margin-top: 87px;
  }
  .words {
    max-height: 3.1em;
  }
}
@media (max-height: 560px) {
  .seats,
  .seats.crowded {
    height: 92px;
    margin-top: 54px;
  }
  .words {
    max-height: 1.55em;
  }
}
</style>
