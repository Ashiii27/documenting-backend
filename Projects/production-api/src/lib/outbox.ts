import type { Db } from './db.ts';

type Event = { id: string; type: string; payload: unknown };

/** Takes what's in the outbox to the queue. Rather twice than not at all: the queue recognises the id. */
export function relayOutbox(db: Db, send: (events: Event[]) => Promise<unknown>) {
  return db.$transaction(async (tx) => {
    const events = await tx.$queryRaw<Event[]>`
      SELECT id, type, payload FROM outbox_events
       WHERE sent_at IS NULL ORDER BY id LIMIT 50
         FOR UPDATE SKIP LOCKED`; // a second worker takes other ones
    if (events.length === 0) return 0;
    await send(events);
    await tx.outboxEvent.updateMany({ where: { id: { in: events.map((e) => e.id) } }, data: { sentAt: new Date() } });
    return events.length;
  });
}
