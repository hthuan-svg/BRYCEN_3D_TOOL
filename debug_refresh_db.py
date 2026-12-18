import sys
sys.path.insert(0, "/app")
from auth import get_db_connection, hash_token

with get_db_connection() as conn:
    with conn.cursor() as cur:
        cur.execute("SELECT refresh_token_hash, user_id, expires_at, revoked_at FROM user_sessions WHERE revoked_at IS NULL ORDER BY created_at DESC LIMIT 5")
        rows = cur.fetchall()
        for row in rows:
            print("Session:", row)
            cur2 = conn.cursor()
            cur2.execute("SELECT user_id, expires_at, revoked_at FROM user_sessions WHERE refresh_token_hash = %s", (row['refresh_token_hash'],))
            row2 = cur2.fetchone()
            print("  Query result:", row2)
            if row2:
                import datetime
                now = datetime.datetime.now(datetime.timezone.utc)
                print("  now:", now)
                print("  expires_at:", row2[1])
                print("  revoked_at:", row2[2])
                print("  row[2] (revoked_at):", bool(row2[2]))
                print("  expires_at < now:", row2[1] < now if row2[1] else "N/A")