"""One slow request. Does everybody else have to wait?     python3 blocked.py"""
import asyncio
import time


def calculate(seconds):  # keeps the processor busy, like a big report
    end = time.perf_counter() + seconds
    while time.perf_counter() < end:
        pass


async def handle(path):
    if path == "/calculate":
        calculate(0.5)
    if path == "/wait":
        await asyncio.sleep(0.5)  # like waiting for a database
    if path == "/calculate in a thread":
        await asyncio.to_thread(calculate, 0.5)


async def main():
    for slow in ["/wait", "/calculate", "/calculate in a thread"]:
        start = time.perf_counter()
        other = asyncio.create_task(handle(slow))
        await asyncio.sleep(0.05)
        await handle("/health")
        took = (time.perf_counter() - start) * 1000 - 50
        print(f"while somebody asks for {slow:<23} /health takes {took:.0f} ms")
        await other


asyncio.run(main())
