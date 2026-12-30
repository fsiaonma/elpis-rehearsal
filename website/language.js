import { ref, watch } from 'vue'
export const en = ref(false)
try {
  en.value = sessionStorage.getItem('rehearsal-language') === 'en'
} catch {}
export const t = (zh, english) => (en.value ? english : zh)
watch(
  en,
  () => {
    document.documentElement.lang = t('zh-CN', 'en')
    try {
      sessionStorage.setItem('rehearsal-language', t('zh', 'en'))
    } catch {}
  },
  { immediate: true },
)
