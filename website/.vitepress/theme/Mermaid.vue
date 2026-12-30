<script setup lang="ts">
// Draws a diagram in the browser, and again when somebody switches between light and dark.
import { useData } from 'vitepress';
import { onMounted, ref, watch } from 'vue';

const props = defineProps<{ code: string }>();
const { isDark } = useData();
const svg = ref('');

async function draw() {
  const { default: mermaid } = await import('mermaid'); // it's big, so only load it where it's needed
  mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: isDark.value ? 'dark' : 'default' });
  const id = `m${Math.random().toString(36).slice(2)}`;
  svg.value = (await mermaid.render(id, decodeURIComponent(props.code))).svg;
}
onMounted(draw);
watch(isDark, draw);
</script>

<template>
  <div class="mermaid" v-html="svg" />
</template>
