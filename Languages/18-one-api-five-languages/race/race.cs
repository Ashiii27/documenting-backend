// 50 people try to buy the last ticket. Run: dotnet run race.cs
Console.WriteLine($"no lock:   {await Sell(useLock: false)}");
Console.WriteLine($"with lock: {await Sell(useLock: true)}");

static async Task<string> Sell(bool useLock)
{
    int stock = 1, sold = 0;
    // `lock` can't contain an `await`, so async code uses a SemaphoreSlim.
    var gate = new SemaphoreSlim(1);

    async Task Buy()
    {
        if (Volatile.Read(ref stock) > 0)
        {
            await Task.Delay(1); // stands in for a database call
            Interlocked.Decrement(ref stock);
            Interlocked.Increment(ref sold);
        }
    }

    async Task BuyWithLock()
    {
        await gate.WaitAsync();
        try { await Buy(); }
        finally { gate.Release(); }
    }

    await Task.WhenAll(Enumerable.Range(0, 50).Select(_ => Task.Run(useLock ? BuyWithLock : Buy)));
    return $"sold {sold}, stock left {stock}";
}
