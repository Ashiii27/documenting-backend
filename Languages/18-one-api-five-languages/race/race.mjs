// 50 people try to buy the last ticket. Run: node race.mjs
const pause = () => new Promise((resolve) => setTimeout(resolve, 1));

async function sell({ waits }) {
  let stock = 1;
  let sold = 0;
  async function buy() {
    if (stock > 0) {
      if (waits) await pause(); // stands in for a database call
      stock--;
      sold++;
    }
  }
  await Promise.all(Array.from({ length: 50 }, buy));
  return `sold ${sold}, stock left ${stock}`;
}

console.log('nothing awaited in between:', await sell({ waits: false }));
console.log('await in between:          ', await sell({ waits: true }));
