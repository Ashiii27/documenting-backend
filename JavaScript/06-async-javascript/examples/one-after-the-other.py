"""Three questions to slow services: one after the other, or all at once?

    python one-after-the-other.py
"""

import asyncio
import time


async def ask(name: str, seconds: float) -> str:
    await asyncio.sleep(seconds)
    return name


async def one_after_the_other():
    await ask("customer", 0.3)
    await ask("orders", 0.2)
    await ask("weather", 0.1)


async def all_at_once():
    await asyncio.gather(ask("customer", 0.3), ask("orders", 0.2), ask("weather", 0.1))


async def main():
    for label, work in [("one after the other", one_after_the_other), ("all at once", all_at_once)]:
        start = time.perf_counter()
        await work()
        print(label.ljust(20), f"{round((time.perf_counter() - start) * 100) * 10} ms")


asyncio.run(main())
