// 50 people try to buy the last ticket. Run: java Race.java
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

public class Race {
    final AtomicInteger stock = new AtomicInteger(1);
    final AtomicInteger sold = new AtomicInteger();

    void buy() throws InterruptedException {
        if (stock.get() > 0) {
            Thread.sleep(1); // stands in for a database call
            stock.decrementAndGet();
            sold.incrementAndGet();
        }
    }

    synchronized void buyWithLock() throws InterruptedException {
        buy();
    }

    static String sell(boolean useLock) {
        var shop = new Race();
        try (var threads = Executors.newVirtualThreadPerTaskExecutor()) {
            for (int i = 0; i < 50; i++) {
                threads.submit(() -> {
                    if (useLock) shop.buyWithLock();
                    else shop.buy();
                    return null;
                });
            }
        } // leaving this block waits for every thread
        return "sold " + shop.sold + ", stock left " + shop.stock;
    }

    public static void main(String[] args) {
        System.out.println("no lock:   " + sell(false));
        System.out.println("with lock: " + sell(true));
    }
}
