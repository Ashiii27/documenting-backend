// 40 pictures to resize, but at most 5 at the same time.
//
//   node at-most.mjs

import { setTimeout as wait } from 'node:timers/promises';

/** Like Promise.all(list.map(work)), but only `limit` of them run at the same time. */
export async function atMost(limit, list, work) {
  const results = new Array(list.length);
  let next = 0;
  let failed = false;
  async function worker() {
    while (next < list.length && !failed) {
      const i = next++;
      try {
        results[i] = await work(list[i], i);
      } catch (error) {
        failed = true;                                  // the others don't start anything new
        throw error;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, list.length) }, worker));
  return results;
}

if (import.meta.main) {
  let running = 0;
  let most = 0;
  const resize = async (n) => {
    most = Math.max(most, ++running);
    await wait(10 + Math.random() * 20);
    running--;
    return `picture-${n}.jpg`;
  };
  const list = Array.from({ length: 40 }, (_, i) => i);

  await Promise.all(list.map(resize));
  console.log('Promise.all:', most, 'at the same time');

  most = 0;
  const results = await atMost(5, list, resize);
  console.log('atMost(5):  ', most, 'at the same time,', results.length, 'results, in the right order:', results[7]);

  let started = 0;
  await atMost(5, list, async (n) => {
    started++;
    await wait(5);
    if (n === 3) throw new Error('picture 3 is broken');
  }).catch((error) => console.log('with an error:', error.message, `(${started} of 40 were started)`));
}
