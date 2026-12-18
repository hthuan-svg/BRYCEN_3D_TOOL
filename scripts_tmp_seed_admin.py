import os
# Temporary local seed script for UI gate testing (dev machine only).
# Creates the admin user expected by test_ui_gate.py (admin / os.getenv("BRYCEN_BPO3D_ADMIN_PASSWORD", "CHANGE_ME_ADMIN_PASSWORD")).
import bcrypt
import psycopg2

DB_URL = 'postgresql://postgres:postgres@localhost:5432/brycen'
ADMIN_PASSWORD = 'os.getenv("BRYCEN_BPO3D_ADMIN_PASSWORD", "CHANGE_ME_ADMIN_PASSWORD")'


def main():
    password_hash = bcrypt.hashpw(ADMIN_PASSWORD.encode(), bcrypt.gensalt(12)).decode()
    conn = psycopg2.connect(DB_URL)
    cur = conn.cursor()
    cur.execute(
        """
        INSERT INTO users (username, email, password_hash, full_name, role_id, is_superuser)
        SELECT 'admin', 'admin@brycen.local', %s, 'System Administrator', id, TRUE
        FROM roles WHERE name = 'admin'
        ON CONFLICT (username) DO NOTHING
        RETURNING username
        """,
        (password_hash,),
    )
    row = cur.fetchone()
    conn.commit()
    cur.close()
    conn.close()
    print('Created:', row[0] if row else 'already exists')


if __name__ == '__main__':
    main()
