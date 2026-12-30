"""A small but complete job queue in PostgreSQL: retries, waiting times, crashes and a dead pile."""
import random

from psycopg.types.json import Jsonb

SCHEMA = """
CREATE TABLE IF NOT EXISTS jobs (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kind        text NOT NULL,
  payload     jsonb NOT NULL,
  status      text NOT NULL DEFAULT 'ready' CHECK (status IN ('ready', 'running', 'done', 'dead')),
  attempts    int NOT NULL DEFAULT 0,
  run_at      timestamptz NOT NULL DEFAULT now(),
  lease_until timestamptz,
  last_error  text
);
CREATE INDEX IF NOT EXISTS jobs_waiting ON jobs (run_at) WHERE status IN ('ready', 'running');
"""

# Take one job that is due, or one whose worker disappeared. No two workers can get the same one.
CLAIM = """
UPDATE jobs SET status = 'running', attempts = attempts + 1, lease_until = now() + make_interval(secs => %(lease)s)
WHERE id = (
  SELECT id FROM jobs
  WHERE (status = 'ready' AND run_at <= now()) OR (status = 'running' AND lease_until < now())
  ORDER BY run_at
  FOR UPDATE SKIP LOCKED
  LIMIT 1
)
RETURNING id, kind, payload, attempts
"""


def add(db, kind, payload, delay=0):
    """Call this in the same transaction as the change that needs the job."""
    db.execute(
        "INSERT INTO jobs (kind, payload, run_at) VALUES (%s, %s, now() + make_interval(secs => %s))",
        (kind, Jsonb(payload), delay),
    )


def wait_before_retry(attempt, base=1.0, longest=3600.0):
    """1, 2, 4, 8… seconds, times a random amount so that failed jobs don't all return together."""
    return min(longest, base * 2 ** (attempt - 1)) * random.uniform(0.5, 1.0)


def run_one(db, handlers, lease=30, max_attempts=5, base=1.0):
    """Run one job. Returns (id, kind, attempt, result), or None when nothing is due.
    `db` must be in autocommit mode: the claim has to be saved before the work starts."""
    row = db.execute(CLAIM, {"lease": lease}).fetchone()
    if row is None:
        return None
    job_id, kind, payload, attempt = row
    # "AND attempts = …" means: only if this job is still mine. A slow worker may have lost it.
    mine = "WHERE id = %(id)s AND attempts = %(attempt)s AND status = 'running'"
    values = {"id": job_id, "attempt": attempt}
    if attempt > max_attempts:  # it keeps killing its worker, so nobody was left to mark it
        db.execute(f"UPDATE jobs SET status = 'dead', last_error = 'worker lost' {mine}", values)
        return job_id, kind, attempt, "dead: worker lost"
    try:
        handlers[kind](payload)
    except Exception as err:
        values |= {"error": repr(err), "wait": wait_before_retry(attempt, base)}
        if attempt == max_attempts:
            db.execute(f"UPDATE jobs SET status = 'dead', last_error = %(error)s {mine}", values)
            return job_id, kind, attempt, f"dead: {err}"
        db.execute(
            f"""UPDATE jobs SET status = 'ready', last_error = %(error)s,
                run_at = now() + make_interval(secs => %(wait)s) {mine}""",
            values,
        )
        return job_id, kind, attempt, f"will retry: {err}"
    db.execute(f"UPDATE jobs SET status = 'done' {mine}", values)
    return job_id, kind, attempt, "done"
