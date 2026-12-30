#!/usr/bin/env node
// A small command with options.     node greet.mjs --name Ada --times 2
import { parseArgs } from 'node:util';

const { values } = parseArgs({
  options: {
    name: { type: 'string', short: 'n', default: 'world' },
    times: { type: 'string', short: 't', default: '1' },
  },
});

const times = Number(values.times);
if (!Number.isInteger(times) || times < 1) {
  console.error('--times must be a whole number from 1');
  process.exitCode = 2;                       // 2: called in the wrong way
} else {
  for (let i = 0; i < times; i++) console.log(`Hello, ${values.name}!`);
}
