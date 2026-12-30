import { createApp, h, watchEffect } from 'vue'
import Room from '../../app/pages/Room.vue'
import '../../app/pages/room.css'
import { en, t } from '../language'
import { transport } from './client'
import { text } from './text'
import './room.css'

watchEffect(() => {
  document.title = t('预演 · 在线体验', 'Online demo') + ' | Elpis Rehearsal'
})
const app = createApp({
  render: () =>
    h(Room, null, {
      language: () =>
        h(
          'div',
          { class: 'locale', role: 'group', 'aria-label': t('选择语言', 'Language') },
          [false, true].map((english) =>
            h(
              'button',
              {
                type: 'button',
                lang: english ? 'en' : 'zh-CN',
                'aria-label': english ? 'English' : '中文',
                'aria-pressed': en.value === english,
                onClick: () => {
                  en.value = english
                },
              },
              english ? 'EN' : '中文',
            ),
          ),
        ),
    }),
})
app.provide('rehearsal-platform', { text, transport, english: en })
app.mount('#site')
