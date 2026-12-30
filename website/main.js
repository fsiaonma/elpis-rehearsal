import { createApp } from 'vue'
import Website from './Website.vue'
import './site.css'
createApp(Website, { demo: document.body.hasAttribute('data-demo') }).mount('#site')
