"""Cancelling an order. There is a mistake in the SQL. Which test finds it?"""


def cancel_order(db, order_id: int) -> bool:
    changed = db.execute(
        "UPDATE orders SET status = 'cancelled' WHERE id = %s AND status <> 'shiped'",
        (order_id,),
    )
    return changed.rowcount == 1
