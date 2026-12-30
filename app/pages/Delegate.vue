<script setup lang="ts">
import { computed, useId, ref, watch, onUnmounted } from 'vue'
import type { Seat } from '../modules/room/core'
import { duration, phrasing, type Direction } from '../modules/room/gestures'
const props = defineProps<{
  id: Seat
  talk: boolean
  flip: boolean
  pose?: Direction
  text?: string
  cue?: string
}>()
const uid = useId()
const styles = {
  left: ['#30334a', '#656f95', '#f4bc99', '#252135', '#e0e6f5'],
  right: ['#965641', '#ea9d7b', '#ffcead', '#462634', '#fff5ec'],
  guest: ['#20394b', '#557189', '#dda07a', '#565462', '#dae4f4'],
  p1: ['#306665', '#70aaa1', '#efb090', '#2f2332', '#faf7e9'],
  p2: ['#704057', '#b36f83', '#f9c49b', '#6b3827', '#ffeddd'],
  p3: ['#625148', '#b39179', '#c68866', '#242133', '#e9dfcf'],
}
const c = computed(() => styles[props.id])
const long = computed(() => ['right', 'p1', 'p2'].includes(props.id))
const glasses = computed(() => ['left', 'p1', 'guest'].includes(props.id))
const look = computed(() => props.pose?.gaze ?? 0)
const mood = computed(() => props.pose?.expression ?? 'listen')
const cast = ['left', 'right', 'p1', 'p2', 'p3', 'guest']
const offset = computed(() => cast.indexOf(props.id))
const bodyStyle = computed(() => ({
  '--hair': c.value[3],
  '--skin': c.value[2],
  '--lapel': c.value[1],
  '--jacket': c.value[0],
  '--turn': look.value * 6.5 + 'px',
  '--tilt': look.value * 4 + 'deg',
  '--eye': look.value * 3.1 + 'px',
  '--lag': (props.pose?.delay ?? 0) * 0.47 + 'ms',
  '--phase': -(offset.value * 1.37 + 0.5) + 's',
  '--tempo': 4.5 + offset.value * 0.43 + 's',
}))
const head = ref<SVGGElement>(),
  body = ref<SVGGElement>(),
  lips = ref<SVGGElement>(),
  arm = ref<SVGGElement>()
const gestures = {
  nod: ['translateY(4px) rotate(-3deg)', 'translateY(-1px) rotate(1deg)'],
  tilt: ['translateY(-2px) rotate(-7deg)', 'rotate(-4deg)'],
  lean: ['translateY(2px) rotate(3deg)', 'rotate(2deg)'],
  recoil: ['translateY(-3px) rotate(5deg)', 'translateY(-1px) rotate(-2deg)'],
  explain: ['rotate(4deg)', 'translateY(2px) rotate(-3deg)'],
  rest: ['none', 'none'],
}
let motions: Animation[] = []
function clear() {
  motions.forEach((a) => a.cancel())
  motions = []
}
onUnmounted(clear)
watch(
  [() => props.cue, () => props.talk, body],
  () => {
    clear()
    const pose = props.pose
    if (
      !props.cue ||
      !pose ||
      !body.value?.animate ||
      !head.value ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return
    const { delay, gesture } = pose
    const span = duration(props.text || '')
    const timing = {
      duration: Math.min(span - delay, pose.speaker ? 3200 : 1950),
      delay,
      easing: 'ease-in-out',
    }
    if (gesture !== 'rest') {
      const [accent, settle] = gestures[gesture]
      motions.push(
        head.value.animate(
          ['none', accent, settle, 'none'].map((transform) => ({ transform })),
          timing,
        ),
      )
      const scale = gesture === 'recoil' ? 0.955 : gesture === 'lean' ? 1.048 : 1.021
      motions.push(
        body.value.animate(
          [{ transform: 'none' }, { transform: 'scale(' + scale + ')', offset: 0.35 }, { transform: 'none' }],
          timing,
        ),
      )
    }
    if (props.talk && lips.value && props.text) {
      motions.push(lips.value.animate(phrasing(props.text), { duration: span }))
    }
    if (arm.value && pose.hand !== 'still' && (props.text?.length ?? 0) > 6) {
      const thinking = pose.hand === 'chin'
      const lift = thinking ? 42 : pose.hand === 'point' ? 12 : -7
      const start = 'translateY(96px) rotate(19deg)'
      const up = 'translateY(' + (thinking ? -5 : 9) + 'px) rotate(' + lift + 'deg)'
      motions.push(
        arm.value.animate(
          [
            { transform: start },
            { transform: up, offset: 0.27 },
            {
              transform:
                'translateY(' + (thinking ? -6 : 17) + 'px) rotate(' + (lift + (thinking ? 1 : 7)) + 'deg)',
              offset: 0.52,
            },
            { transform: up, offset: 0.68 },
            { transform: start },
          ],
          { ...timing, delay: delay + 130, duration: Math.min(thinking ? 2950 : 2220, span - delay - 180) },
        ),
      )
    }
  },
  { flush: 'post', immediate: true },
)
</script>
<template>
  <svg
    aria-hidden="true"
    viewBox="0 0 160 164"
    :class="['human', id, mood, { talk, live: !!pose }]"
    :data-gaze="pose && look"
    :data-action="pose?.gesture"
    :data-expression="pose && mood"
    :style="bodyStyle"
  >
    <defs>
      <clipPath :id="'sleeve-' + uid"><rect x="-8" y="0" width="172" height="159" /></clipPath>
      <linearGradient :id="'suit-' + uid" x2=".78" y2=".78">
        <stop :stop-color="c[1]" />
        <stop offset=".76" :stop-color="c[0]" />
      </linearGradient>
      <linearGradient :id="'skin-' + uid" x1=".1" y1="1" x2=".75" y2="0">
        <stop stop-color="#bd624c" />
        <stop offset=".49" :stop-color="c[2]" />
        <stop offset="1" stop-color="#ffddbf" />
      </linearGradient>
    </defs>
    <path d="M21 156L17 95Q16 80 31 78Q82 72 128 78Q143 79 143 97L139 156" fill="#34374b" />
    <path d="M21 155V96Q21 83 34 82H129Q139 83 139 97V155" fill="#55586d" />
    <g class="breath">
      <g ref="body" class="torso">
        <path
          v-if="long"
          d="M39 58Q36 13 81 14Q123 12 123 64Q120 105 142 127Q99 141 25 118Q42 99 39 58"
          fill="var(--hair)"
        />
        <path d="M67 94V112L44 119L79 160L114 120L98 113L97 86" fill="var(--skin)" />
        <path d="M67 95Q85 122 98 110L97 92" fill="#a95546" opacity=".6" />
        <path d="M46 119L65 110L83 129L100 110L127 124L112 164H44Z" :fill="c[4]" />
        <path v-if="!long" d="M75 125L90 125L86 133L92 164H76L80 133Z" fill="var(--jacket)" />
        <path
          d="M5 164Q12 130 26 125L62 111L78 164H5 M157 164Q151 130 138 125L103 111L90 164Z"
          :fill="'url(#suit-' + uid + ')'"
        />
        <path
          d="M65 109L42 119L46 135L55 135L49 141L72 164H80Z M101 109L118 117L121 133L112 134L118 140L96 164H89Z"
          fill="var(--lapel)"
        />
        <path d="M24 130L36 164H26Z M139 130L132 164H143Z" opacity=".12" />
        <g class="turn">
          <g class="head" ref="head">
            <ellipse v-if="id === 'p1'" cx="64" cy="20" rx="23" ry="18" fill="var(--hair)" />
            <ellipse cx="47" cy="70" rx="7" ry="11" fill="var(--skin)" />
            <ellipse cx="115" cy="70" rx="7" ry="11" fill="var(--skin)" />
            <path
              d="M47 54Q46 21 81 21Q118 20 116 60L113 80Q111 98 91 108Q81 113 71 108Q52 98 50 81Z"
              :fill="'url(#skin-' + uid + ')'"
            />
            <path
              v-if="id === 'right'"
              d="M44 91Q21 11 74 9Q91 7 98 16Q123 14 124 57L119 82Q116 50 96 34Q89 46 62 55Q47 61 44 91Z"
              fill="var(--hair)"
            />
            <path
              v-else-if="long"
              d="M48 77C17 16 74 6 86 13Q122 9 121 64Q97 57 88 33Q79 52 54 51Z"
              fill="var(--hair)"
            />
            <path
              v-else-if="id === 'guest'"
              d="M47 64Q30 22 62 15Q98 4 117 24L127 22Q127 39 110 42Q80 32 64 45Q57 47 55 75Z"
              fill="var(--hair)"
            />
            <path
              v-else
              d="M47 65Q29 30 52 22Q64 3 96 12L121 15L117 21L127 21Q122 40 101 40Q64 34 61 46L54 72Z"
              fill="var(--hair)"
            />
            <path d="M52 37Q64 15 93 22Q68 22 52 37" fill="#fff" opacity=".16" />
            <g v-if="long" fill="#ffe5a1">
              <circle cx="46" cy="80" r="3" />
              <circle cx="116" cy="80" r="3" />
            </g>
            <path
              v-if="id === 'guest' || id === 'p3'"
              d="M54 88Q81 128 109 88"
              fill="none"
              stroke="var(--hair)"
              stroke-width="5"
              opacity=".36"
            />
            <g class="face">
              <g fill="none" stroke-linecap="round">
                <path d="M81 68L83 78L78 80" stroke="#a35241" stroke-width="1.7" />
                <path class="brow near" d="M57 59Q64 55 73 58" stroke="var(--hair)" stroke-width="3.2" />
                <path class="brow far" d="M89 58Q98 55 105 59" stroke="var(--hair)" stroke-width="3.2" />
              </g>
              <g class="eyelids">
                <g class="eyes">
                  <g v-for="x in [66, 96]" :key="x" :transform="'translate(' + x + ' 68)'">
                    <ellipse rx="6.1" ry="4.25" fill="#fff9ef" />
                    <g class="pupil">
                      <ellipse rx="3.5" ry="4.25" fill="#30242a" />
                      <circle cx="-1" cy="-1.5" r="1" fill="white" />
                    </g>
                    <path d="M-6 0Q-2 -6.7 6 -1" stroke="#543038" stroke-width="1.65" fill="none" />
                  </g>
                </g>
              </g>
              <path
                v-if="glasses"
                d="M50 64L54 65Q66 62 78 65Q78 80 66 78Q55 78 54 65M78 67Q81 65 84 67M84 65Q96 62 108 65Q107 79 96 78Q85 79 84 65L84 67M108 65L112 64"
                fill="#607fb0"
                fill-opacity=".09"
                stroke="#342e40"
                stroke-width="2.35"
              />
              <g class="mouth">
                <path
                  class="smile"
                  d="M72 90Q81 94 90 90"
                  stroke="#823c39"
                  stroke-width="2.3"
                  stroke-linecap="round"
                  fill="none"
                />
                <g class="lips" ref="lips">
                  <path d="M71 90Q81 87 91 90Q89 100 81 100Q73 100 71 90" fill="#632932" />
                  <path d="M74 90Q81 89 88 90L87 92H75Z" fill="#fff7e8" />
                  <path d="M76 98Q81 94 86 98Q81 101 76 98" fill="#cf716b" />
                </g>
              </g>
            </g>
          </g>
        </g>
        <g
          v-if="pose"
          :clip-path="'url(#sleeve-' + uid + ')'"
          :transform="flip ? 'translate(160 0) scale(-1 1)' : ''"
        >
          <g ref="arm" class="arm">
            <path d="M22 159Q15 145 15 126L34 124L41 159Z" :fill="'url(#suit-' + uid + ')'" />
            <path d="M15 127L15 119L32 118L34 125Z" fill="#faf8f2" />
            <g
              v-if="pose.hand === 'chin' || pose.hand === 'point'"
              fill="var(--skin)"
              stroke="#9f5e47"
              stroke-opacity=".4"
              stroke-linejoin="round"
            >
              <path
                d="M17 120L12 105Q10 99 15 99L23 97L24 83Q26 78 29 83L31 101L36 98Q41 98 40 103L35 113L31 119Z"
              />
              <path d="M14 103L23 102M15 108L23 107M16 113L22 112M31 101L30 108" fill="none" />
            </g>
            <g
              v-else
              transform="translate(32 0) scale(.84 1) translate(-32 0)"
              fill="var(--skin)"
              stroke="#9f5e47"
              stroke-opacity=".35"
              stroke-width="1.2"
              stroke-linejoin="round"
            >
              <path
                d="M17 120Q17 115 12 107L6 94Q5 89 10 92L17 101L12 86Q12 81 16 84L23 98L19 82Q19 78 24 81L29 97L28 88Q30 83 33 88L36 105L42 99Q48 98 45 104L37 114L31 119Z"
              />
              <path d="M36 105Q29 105 26 110" fill="none" />
            </g>
          </g>
        </g>
      </g>
    </g>
  </svg>
</template>
<style scoped>
.human {
  overflow: visible;
  display: block;
  width: 100%;
  height: 100%;
  transform-origin: 50% 100%;
  transition: transform 0.28s;
}
.breath,
.torso {
  transform-origin: 80px 157px;
}
.turn,
.head {
  transform-origin: 81px 105px;
}
.turn {
  transform: translateX(calc(var(--turn) * 0.62)) rotate(var(--tilt));
}
.face {
  transform: translateX(var(--turn));
}
.pupil {
  transform: translateX(var(--eye));
}
.brow,
.eyes,
.eyelids,
.mouth {
  transform-box: fill-box;
  transform-origin: center;
}
.arm {
  transform-origin: 26px 158px;
  transform: translateY(96px) rotate(19deg);
}
.lips {
  transform-origin: 81px 90px;
  transform: scaleY(0);
}
.question .near {
  transform: translateY(-5px) rotate(-8deg);
}
.question .far {
  transform: translateY(-1px) rotate(5deg);
}
.question .eyelids {
  transform: scaleY(1.14);
}
.concern .near {
  transform: rotate(18deg) translateY(1px);
}
.concern .far {
  transform: rotate(-18deg) translateY(1px);
}
.concern .eyelids,
.consider .eyelids {
  transform: scaleY(0.72);
}
.consider .near {
  transform: rotate(12deg);
}
.consider .far {
  transform: translateY(-2px);
}
.concern .smile {
  d: path('M73 92 Q81 88 89 92');
}
.agreement .smile,
.soft .smile {
  d: path('M70 88 Q81 101 92 88');
}
.agreement .eyelids,
.soft .eyelids {
  transform: scaleY(0.84);
}
.agreement .brow,
.proposal .brow {
  transform: translateY(-2.5px);
}
.consider .smile,
.question .smile,
.neutral .smile {
  d: path('M73 91 Q81 92 89 91');
}
.talk .smile {
  opacity: 0.72;
}
@media (prefers-reduced-motion: no-preference) {
  .live .eyes {
    animation: blink var(--tempo) var(--phase) infinite;
  }
  .live .breath {
    animation: breathe-in var(--tempo) var(--phase) ease-in-out infinite;
  }
  .live .turn,
  .live .face {
    transition: transform 0.44s cubic-bezier(0.2, 0.65, 0.2, 1) var(--lag);
  }
  .live .pupil {
    transition: transform 0.15s ease-out;
  }
  .live .brow,
  .live .eyelids,
  .live .smile {
    transition:
      transform 0.28s var(--lag),
      d 0.3s var(--lag);
  }
  @keyframes blink {
    0%,
    94%,
    100% {
      transform: scaleY(1);
    }
    97% {
      transform: scaleY(0.06);
    }
  }
  @keyframes breathe-in {
    0%,
    100% {
      transform: scaleY(0.994);
    }
    50% {
      transform: scaleY(1.013);
    }
  }
}
</style>
