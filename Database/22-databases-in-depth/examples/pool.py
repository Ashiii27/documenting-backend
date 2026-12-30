"""A pool of 5 connections, 20 requests, and one slow call made at the wrong moment."""
import os
import time
from concurrent.futures import ThreadPoolExecutor

from psycopg_pool import ConnectionPool, PoolTimeout

URL = os.environ["DATABASE_URL"]


def call_payment_provider():
    time.sleep(0.5)


def holding_the_connection(pool):
    with pool.connection() as db:
        db.execute("SELECT 1")
        call_payment_provider()  # the connection sits idle, and nobody else can use it
        db.execute("SELECT 1")


def giving_it_back_first(pool):
    with pool.connection() as db:
        db.execute("SELECT 1")
    call_payment_provider()
    with pool.connection() as db:
        db.execute("SELECT 1")


def run(work):
    with ConnectionPool(URL, min_size=5, max_size=5, timeout=1) as pool:
        pool.wait()

        def request(_):
            try:
                work(pool)
                return "ok"
            except PoolTimeout:
                return "no connection in time"

        start = time.perf_counter()
        with ThreadPoolExecutor(20) as people:
            results = list(people.map(request, range(20)))
        took = time.perf_counter() - start
    counts = {result: results.count(result) for result in sorted(set(results), reverse=True)}
    print(f"{work.__name__:<24} {took:.1f}s  {counts}")


run(holding_the_connection)
run(giving_it_back_first)
