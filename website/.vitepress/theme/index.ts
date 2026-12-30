import type { Theme } from 'vitepress';
import DefaultTheme from 'vitepress/theme';
import { h } from 'vue';
import Mermaid from './Mermaid.vue';
import Terminal from './Terminal.vue';
import './style.css';

export default {
  extends: DefaultTheme,
  Layout: () => h(DefaultTheme.Layout, null, { 'home-hero-image': () => h(Terminal) }),
  enhanceApp: ({ app }) => { app.component('Mermaid', Mermaid); },
} satisfies Theme;
