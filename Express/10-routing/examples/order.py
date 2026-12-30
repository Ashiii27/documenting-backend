# /users/{id} is registered first, /users/me second. Who answers GET /users/me?
# Start: uv run --with "fastapi[standard]" order.py
from fastapi import FastAPI
from fastapi.testclient import TestClient

app = FastAPI()


@app.get("/users/{id}")
def one(id: str):
    return f'the user with id "{id}"'


@app.get("/users/me")
def me():
    return "you"


client = TestClient(app)
print("GET    ", client.get("/users/me").json())
print("DELETE ", client.delete("/users/me").status_code)
