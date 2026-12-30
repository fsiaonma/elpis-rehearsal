<script setup lang="ts">
// Each family of Bézier curves describes a translucent, folded ribbon.
function weave(a: number[], b: number[], count: number) {
  return Array.from({ length: count }, (_, i) => {
    const t = (1 - Math.cos((Math.PI * i) / (count - 1))) / 2
    const c = a.map((x, j) => (x * (1 - t) + b[j] * t).toFixed(2))
    return 'M' + c.slice(0, 2).join(' ') + ' C' + c.slice(2).join(' ')
  })
}
const near = weave(
  [38, 99, 78, 151, 114, 177, 169, 114, 217, 59, 244, 2, 304, 28, 351, 48, 354, 120, 379, 126],
  [6, 84, 82, 124, 78, 24, 147, 38, 205, 50, 242, 194, 321, 152, 358, 132, 373, 84, 410, 100],
  158,
)
const far = weave(
  [30, 92, 64, 80, 84, 4, 143, 23, 208, 44, 221, 155, 283, 150, 350, 145, 343, 72, 411, 94],
  [2, 104, 68, 92, 77, 193, 144, 147, 214, 98, 235, 29, 292, 48, 337, 63, 317, 147, 390, 113],
  125,
)
</script>
<template>
  <svg class="silk" viewBox="0 0 414 180" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="dawn">
        <stop stop-color="#bdc9ff" stop-opacity="0" />
        <stop offset=".23" stop-color="#9396fb" />
        <stop offset=".46" stop-color="#866de0" />
        <stop offset=".64" stop-color="#f3a390" />
        <stop offset=".8" stop-color="#ffbf7e" />
        <stop offset="1" stop-color="#fbc4a2" stop-opacity="0" />
      </linearGradient>
      <linearGradient id="iris">
        <stop stop-color="#8cbffd" stop-opacity="0" />
        <stop offset=".19" stop-color="#74acfe" />
        <stop offset=".38" stop-color="#5162db" />
        <stop offset=".57" stop-color="#8c68ee" />
        <stop offset=".76" stop-color="#e297ca" />
        <stop offset="1" stop-color="#ffe0c5" stop-opacity="0" />
      </linearGradient>
    </defs>
    <g stroke="url(#dawn)" stroke-width="1.15" stroke-opacity=".26">
      <path v-for="d in far" :key="d" :d="d" />
    </g>
    <g stroke="url(#iris)" stroke-width="1.1" stroke-opacity=".33">
      <path v-for="d in near" :key="d" :d="d" />
    </g>
  </svg>
</template>
