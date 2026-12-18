#!/usr/bin/env python3
import os
"""Test refresh token endpoint"""
import sys
sys.path.insert(0, '/app')

import json
import requests

# Test via direct HTTP request
base_url = "http://localhost:8770"

# First login
login_data = {
    "username": os.getenv("BRYCEN_BPO3D_ADMIN_USER", "admin"),
    "password": os.getenv(
        "BRYCEN_BPO3D_LEGACY_PASSWORD", "CHANGE_ME_LEGACY_PASSWORD"
    ),
}
response = requests.post(f"{base_url}/api/auth/login", json=login_data)
print(f"Login status: {response.status_code}")
print(f"Login response: {response.json()}")

if response.status_code == 200:
    data = response.json()
    refresh_token = data.get("refresh_token")
    access_token = data.get("access_token")
    print(f"Access token: {access_token[:50]}...")
    print(f"Refresh token: {refresh_token[:50]}...")
    
    # Test refresh
    refresh_data = {"refresh_token": refresh_token}
    headers = {"Authorization": f"Bearer {access_token}"}
    response2 = requests.post(f"{base_url}/api/auth/refresh", json=refresh_data, headers=headers)
    print(f"\nRefresh status: {response2.status_code}")
    print(f"Refresh response: {response2.json()}")
    
    # Test /api/auth/me with new token
    if response2.status_code == 200:
        new_access = response2.json().get("access_token")
        headers2 = {"Authorization": f"Bearer {new_access}"}
        response3 = requests.get(f"{base_url}/api/auth/me", headers=headers2)
        print(f"\n/me status: {response3.status_code}")
        print(f"/me response: {response3.json()}")
