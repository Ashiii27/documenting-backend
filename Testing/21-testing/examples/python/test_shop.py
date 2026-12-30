"""Run: DATABASE_URL=… pytest -v (see the README for a throwaway database)."""
import os
from unittest.mock import Mock

import psycopg
import pytest

from shop import cancel_order


def test_with_a_fake_database():
    db = Mock()
    db.execute.return_value.rowcount = 0  # we tell it what to answer…
    assert cancel_order(db, 1) is False  # …and then check that it answered that


@pytest.fixture
def db():
    """A real database. Everything a test does is undone at the end."""
    with psycopg.connect(os.environ["DATABASE_URL"]) as connection:
        connection.execute("CREATE TEMP TABLE orders (id int PRIMARY KEY, status text NOT NULL)")
        yield connection
        connection.rollback()


def test_a_paid_order_can_be_cancelled(db):
    db.execute("INSERT INTO orders VALUES (1, 'paid')")
    assert cancel_order(db, 1) is True


def test_a_shipped_order_cannot_be_cancelled(db):
    db.execute("INSERT INTO orders VALUES (1, 'shipped')")
    assert cancel_order(db, 1) is False
