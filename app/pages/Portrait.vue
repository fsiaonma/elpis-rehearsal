<script setup lang="ts">
import type { Seat } from '../modules/room/core'
import Delegate from './Delegate.vue'
defineProps<{ seat: Seat }>()
</script>
<template>
  <span class="portrait" :class="seat" aria-hidden="true"
    ><Delegate :id="seat" :talk="false" :flip="false"
  /></span>
</template>
