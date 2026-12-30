# A middleware measures how long a request takes. The handler needs 300 ms.
# Start: uv run --with "fastapi[standard]" onion.py
import asyncio
import time

from fastapi import FastAPI
from fastapi.testclient import TestClient

app = FastAPI()


@app.middleware("http")
async def timing(request, call_next):
    start = time.perf_counter()
    response = await call_next(request)
    print(f"after next: {(time.perf_counter() - start) * 1000:.0f} ms")
    return response


@app.get("/")
async def index():
    await asyncio.sleep(0.3)
    return "done"


TestClient(app).get("/")
