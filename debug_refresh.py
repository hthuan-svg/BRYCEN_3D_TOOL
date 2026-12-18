#!/usr/bin/env python3
"""Debug refresh token issue"""
import sys
sys.path.insert(0, '/home/itadmin/brycen-bpo-3d')

from auth import get_user_by_id, get_db_connection

# Test getting user by ID
user_id = 'b6533aec-6415-4351-aa0c-b0f7891748c7'
print(f"Testing get_user_by_id for {user_id}")

try:
    user = get_user_by_id(user_id)
    print(f"User: {user}")
    if user:
        print(f"  id: {user.id}")
        print(f"  username: {user.username}")
        print(f"  role_id: {user.role_id}")
        print(f"  role_name: {user.role_name}")
        print(f"  permissions: {user.permissions}")
        print(f"  is_active: {user.is_active}")
        print(f"  is_superuser: {user.is_superuser}")
except Exception as e:
    print(f"Error: {e}")
    import traceback
    traceback.print_exc()

# Also check the users table directly
print("\nDirect database query:")
with get_db_connection() as conn:
    with conn.cursor() as cur:
        cur.execute("SELECT * FROM users WHERE id = %s", (user_id,))
        row = cur.fetchone()
        print(f"User row: {row}")
        
        if row:
            cur.execute("SELECT * FROM roles WHERE id = %s", (row['role_id'],))
            role = cur.fetchone()
            print(f"Role: {role}")