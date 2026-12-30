"""Why some tests fail only sometimes. Run: python3 flaky.py"""
import datetime
import threading
import time


def results(check, times):
    return "".join("." if check() else "F" for _ in range(times))


# 1. Sleeping and hoping the work is finished.
def sleep_and_hope():
    done = []
    threading.Timer(0.02, lambda: done.append(1)).start()
    time.sleep(0.0203)
    return bool(done)


def wait_for_it():
    done = threading.Event()
    threading.Timer(0.02, done.set).start()
    return done.wait(timeout=5)  # returns as soon as it happens


print("sleep and hope: ", results(sleep_and_hope, 60))
print("wait for it:    ", results(wait_for_it, 60))


# 2. Using today's date.
def is_weekend(day):
    return day.weekday() >= 5


year = [datetime.date(2026, 1, 1) + datetime.timedelta(n) for n in range(365)]
failing = sum(is_weekend(day) for day in year)
print(f"'today is a working day' fails on {failing} days of the year")


# 3. Tests that share data.
shared = []


def test_add():
    shared.append("tea")
    return len(shared) == 1


def test_empty():
    return shared == []


for order in ([test_empty, test_add], [test_add, test_empty]):
    shared.clear()
    print("order", " then ".join(t.__name__ for t in order).ljust(28), "".join("." if t() else "F" for t in order))
