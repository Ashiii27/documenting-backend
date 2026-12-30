"""Save an order AND tell the rest of the company. What if the server dies in between?
Run: python3 outbox.py"""
import os

import psycopg

broker = []  # stands in for RabbitMQ, Kafka or SQS


class PowerCut(BaseException):
    pass


def save_then_send(db, order, die):
    with db.transaction():
        db.execute("INSERT INTO demo_orders VALUES (%s)", (order,))
    if die:
        raise PowerCut
    broker.append(order)


def send_then_save(db, order, die):
    broker.append(order)
    if die:
        raise PowerCut
    with db.transaction():
        db.execute("INSERT INTO demo_orders VALUES (%s)", (order,))


def outbox(db, order, die):
    with db.transaction():  # both rows, or neither
        db.execute("INSERT INTO demo_orders VALUES (%s)", (order,))
        db.execute("INSERT INTO demo_outbox (order_id) VALUES (%s)", (order,))
    if die:
        raise PowerCut


def relay(db):
    """A separate process does this, over and over."""
    with db.transaction():
        rows = db.execute("SELECT id, order_id FROM demo_outbox ORDER BY id FOR UPDATE SKIP LOCKED LIMIT 100").fetchall()
        for row_id, order in rows:
            broker.append(order)  # a crash after this line sends it twice, never zero times
            db.execute("DELETE FROM demo_outbox WHERE id = %s", (row_id,))


with psycopg.connect(os.environ["DATABASE_URL"], autocommit=True) as db:
    for method in (save_then_send, send_then_save, outbox):
        db.execute("DROP TABLE IF EXISTS demo_orders, demo_outbox")
        db.execute("CREATE TABLE demo_orders (id int PRIMARY KEY)")
        db.execute("CREATE TABLE demo_outbox (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, order_id int NOT NULL)")
        broker.clear()
        try:
            method(db, 1, die=True)
        except PowerCut:
            pass
        relay(db)  # after the restart
        saved = [row[0] for row in db.execute("SELECT id FROM demo_orders")]
        verdict = "they agree" if saved == broker else "THEY DISAGREE"
        print(f"{method.__name__:<16} orders saved {str(saved):<5} messages sent {str(broker):<5} {verdict}")
    db.execute("DROP TABLE demo_orders, demo_outbox")
