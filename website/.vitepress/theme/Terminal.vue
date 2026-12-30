<template>
  <!-- The real output of Express/16-database-to-express/examples/wrong.mjs -->
  <pre class="terminal"><i># 20 people, the last book</i>
<i>$</i> npm run wrong
1 copy, <b class="bad">17 loans</b>,
on the shelf: <b class="bad">-16</b>

<i>-- look and take in one step</i>
UPDATE books
   SET copies = copies - 1
 WHERE id = $1
   <b class="good">AND copies &gt; 0</b></pre>
</template>

<style scoped>
.terminal {
  position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%);
  margin: 0; padding: 22px 24px; border: 1px solid #27483a; border-radius: 12px;
  background: #0b1711; color: #cfe3d6; text-align: left; white-space: pre;
  font: 15px/1.6 var(--vp-font-family-mono);
}
i { color: #8fa898; font-style: normal; }
.bad { color: #ff9c8f; }
.good { color: #7ddba3; }
@media (max-width: 639px) { .terminal { font-size: 13px; padding: 16px; } }
</style>
