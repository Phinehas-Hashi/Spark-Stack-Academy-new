"""Race two independent PostgreSQL transactions for the same learner/course guard."""
import os
import threading
from concurrent.futures import ThreadPoolExecutor

import psycopg
from psycopg.errors import UniqueViolation

DSN = os.environ["DATABASE_URL"]
PAYER = "cccccccc-cccc-4ccc-8ccc-cccccccccccc"
COURSE = "dddddddd-dddd-4ddd-8ddd-dddddddddddd"
barrier = threading.Barrier(2)


def attempt(index: int) -> str:
    with psycopg.connect(DSN) as conn:
        try:
            with conn.cursor() as cur:
                barrier.wait(timeout=10)
                cur.execute(
                    """
                    insert into public.payment_transactions
                      (payer_id, course_id, provider, order_type, status, provider_checkout_id)
                    values (%s, %s, 'mpesa', 'course', 'pending', %s)
                    """,
                    (PAYER, COURSE, f"concurrent-checkout-{index}"),
                )
            conn.commit()
            return "accepted"
        except UniqueViolation:
            conn.rollback()
            return "blocked"


with ThreadPoolExecutor(max_workers=2) as pool:
    outcomes = list(pool.map(attempt, (1, 2)))

if sorted(outcomes) != ["accepted", "blocked"]:
    raise SystemExit(f"Expected exactly one accepted and one blocked checkout; got {outcomes}")

with psycopg.connect(DSN) as conn:
    with conn.cursor() as cur:
        cur.execute(
            """
            select count(*) from public.payment_transactions
            where payer_id = %s and course_id = %s
              and provider = 'mpesa' and order_type = 'course'
              and status in ('initiated', 'pending')
            """,
            (PAYER, COURSE),
        )
        open_attempts = cur.fetchone()[0]
        cur.execute(
            """
            select count(*) from private.mpesa_course_checkout_guards
            where payer_id = %s and course_id = %s
            """,
            (PAYER, COURSE),
        )
        guards = cur.fetchone()[0]

if open_attempts != 1 or guards != 1:
    raise SystemExit(
        f"Expected one open attempt and one guard after race; got {open_attempts} and {guards}"
    )

print("PASS: concurrent checkout race allowed exactly one unresolved attempt.")
