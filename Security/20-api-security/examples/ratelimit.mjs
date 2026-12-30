// Three ways to limit requests, given the same burst. Run: node ratelimit.mjs
// Time is passed in, so the result is the same on every run.

export function fixedWindow(limit, seconds) {
  let window = -1, count = 0;
  return (now) => {
    const current = Math.floor(now / seconds);
    if (current !== window) [window, count] = [current, 0];
    return ++count <= limit;
  };
}

export function slidingWindow(limit, seconds) {
  let seen = [];
  return (now) => {
    seen = seen.filter((time) => time > now - seconds);
    if (seen.length >= limit) return false;
    seen.push(now);
    return true;
  };
}

export function tokenBucket(size, perSecond) {
  let tokens = size, last = 0;
  return (now) => {
    tokens = Math.min(size, tokens + (now - last) * perSecond);
    last = now;
    if (tokens < 1) return false;
    tokens--;
    return true;
  };
}

// 100 requests just before the minute ends, and 100 just after.
const burst = [...Array(100).fill(59.9), ...Array(100).fill(60.1)];
const allowed = (limiter) => burst.filter((time) => limiter(time)).length;
console.log('limit: 100 per minute. 200 requests arrive within 0.2 seconds.');
console.log('fixed window  ', allowed(fixedWindow(100, 60)), 'allowed');
console.log('sliding window', allowed(slidingWindow(100, 60)), 'allowed');
console.log('token bucket  ', allowed(tokenBucket(20, 100 / 60)), 'allowed (bucket of 20)');
