"""50 people try to buy the last ticket. Run: python3 race.py"""
import asyncio


async def sell(waits, lock=None):
    stock, sold = 1, 0

    async def buy():
        nonlocal stock, sold
        if stock > 0:
            if waits:
                await asyncio.sleep(0.001)  # stands in for a database call
            stock -= 1
            sold += 1

    async def buy_with_lock():
        async with lock:
            await buy()

    await asyncio.gather(*((buy_with_lock if lock else buy)() for _ in range(50)))
    return f"sold {sold}, stock left {stock}"


async def main():
    print("nothing awaited in between:", await sell(waits=False))
    print("await in between:          ", await sell(waits=True))
    print("await, with a lock:        ", await sell(waits=True, lock=asyncio.Lock()))


asyncio.run(main())
