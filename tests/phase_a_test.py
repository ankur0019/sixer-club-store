"""Phase A rebuild backend tests."""
import os, sys, uuid, time, json, asyncio
import requests
from motor.motor_asyncio import AsyncIOMotorClient

BASE = "https://reseller-hub-179.preview.emergentagent.com/api"
MONGO_URL = "mongodb://localhost:27017"
DB_NAME = "libroearn_db"

results = {"passed": [], "failed": []}


def rec(name, ok, evidence=""):
    if ok:
        results["passed"].append(name)
        print(f"PASS: {name}")
    else:
        results["failed"].append({"name": name, "evidence": evidence})
        print(f"FAIL: {name} -> {evidence}")


async def get_otp(email, purpose):
    client = AsyncIOMotorClient(MONGO_URL)
    db = client[DB_NAME]
    doc = await db.otps.find_one({"email": email, "purpose": purpose})
    client.close()
    return doc


async def otps_exists(email, purpose):
    client = AsyncIOMotorClient(MONGO_URL)
    db = client[DB_NAME]
    doc = await db.otps.find_one({"email": email, "purpose": purpose})
    client.close()
    return doc is not None


async def main():
    rand = uuid.uuid4().hex[:8]
    email = f"testphaseA_{rand}@example.com"

    # 1. request-signup-otp
    r = requests.post(f"{BASE}/auth/request-signup-otp", data={"email": email}, timeout=30)
    ok = r.status_code == 200 and r.json().get("ok") is True
    rec("request-signup-otp 200 ok", ok, f"status={r.status_code} body={r.text[:200]}")

    doc = await get_otp(email, "signup")
    rec("OTP stored in db.otps", doc is not None and "code" in (doc or {}), f"doc={doc}")
    otp_code = doc["code"] if doc else None

    # 2. Signup without otp_code -> 400
    r = requests.post(f"{BASE}/auth/signup", json={
        "email": email, "name": "Test User", "password": "Password123",
        "role": "reseller", "accepted_terms": True
    }, timeout=15)
    ok = r.status_code == 400 and "OTP required" in r.text
    rec("signup without otp -> 400 'Email verification OTP required'", ok, f"status={r.status_code} body={r.text[:200]}")

    # 3. Signup with invalid otp
    r = requests.post(f"{BASE}/auth/signup", json={
        "email": email, "name": "Test User", "password": "Password123",
        "role": "reseller", "accepted_terms": True, "otp_code": "000000"
    }, timeout=15)
    ok = r.status_code == 400 and "Invalid or expired" in r.text
    rec("signup with invalid otp -> 400 'Invalid or expired verification code'", ok, f"status={r.status_code} body={r.text[:200]}")

    # After a failed attempt, attempts counter increased. Refresh OTP by requesting again.
    r0 = requests.post(f"{BASE}/auth/request-signup-otp", data={"email": email}, timeout=30)
    doc2 = await get_otp(email, "signup")
    otp_code = doc2["code"] if doc2 else otp_code

    # 4. Valid signup
    r = requests.post(f"{BASE}/auth/signup", json={
        "email": email, "name": "Test User", "password": "Password123",
        "role": "reseller", "accepted_terms": True, "otp_code": otp_code
    }, timeout=15)
    ok = r.status_code == 200 and "token" in r.json() and r.json().get("user", {}).get("email") == email
    rec("valid signup returns token+user", ok, f"status={r.status_code} body={r.text[:200]}")
    user_token = r.json().get("token") if r.status_code == 200 else None

    consumed = not await otps_exists(email, "signup")
    rec("signup OTP consumed after success", consumed, "otp still exists")

    # 5. request-signup-otp for already-registered email
    r = requests.post(f"{BASE}/auth/request-signup-otp", data={"email": email}, timeout=15)
    ok = r.status_code == 400 and "already registered" in r.text.lower()
    rec("request-signup-otp on existing email -> 400", ok, f"status={r.status_code} body={r.text[:200]}")

    if not user_token:
        print("Cannot continue user-authenticated tests without token")
    else:
        H = {"Authorization": f"Bearer {user_token}"}

        # 6. PUT /profile with only name+bio -> success without OTP
        r = requests.put(f"{BASE}/profile", json={"name": "Test User 2", "bio": "hello"}, headers=H, timeout=15)
        ok = r.status_code == 200 and r.json().get("bio") == "hello"
        rec("PUT /profile name+bio no OTP -> success", ok, f"status={r.status_code} body={r.text[:200]}")

        # 7. PUT /profile with bank but no OTP -> 400
        r = requests.put(f"{BASE}/profile", json={
            "account_holder": "Test", "account_number": "12345678", "bank_name": "HDFC", "ifsc": "HDFC0001"
        }, headers=H, timeout=15)
        ok = r.status_code == 400 and "OTP required" in r.text
        rec("PUT /profile bank fields no OTP -> 400", ok, f"status={r.status_code} body={r.text[:200]}")

        # 8. request bank OTP
        r = requests.post(f"{BASE}/profile/bank/request-otp", headers=H, timeout=15)
        ok = r.status_code == 200 and r.json().get("ok") is True
        rec("POST /profile/bank/request-otp -> 200", ok, f"status={r.status_code} body={r.text[:200]}")
        bank_doc = await get_otp(email, "bank")
        rec("bank OTP stored in db.otps purpose=bank", bank_doc is not None, f"doc={bank_doc}")
        bank_otp = bank_doc["code"] if bank_doc else None

        # 9. PUT /profile with bank fields + valid OTP
        r = requests.put(f"{BASE}/profile", json={
            "account_holder": "Test Holder", "account_number": "12345678",
            "bank_name": "HDFC", "ifsc": "HDFC0001", "otp_code": bank_otp
        }, headers=H, timeout=15)
        ok = r.status_code == 200 and r.json().get("bank", {}).get("account_number") == "12345678"
        rec("PUT /profile bank+OTP -> success (no crash)", ok, f"status={r.status_code} body={r.text[:300]}")

        # 10. PUT /profile with upi_id + valid OTP
        r0 = requests.post(f"{BASE}/profile/bank/request-otp", headers=H, timeout=15)
        bank_doc2 = await get_otp(email, "bank")
        bank_otp2 = bank_doc2["code"] if bank_doc2 else None
        r = requests.put(f"{BASE}/profile", json={"upi_id": "test@upi", "otp_code": bank_otp2}, headers=H, timeout=15)
        ok = r.status_code == 200 and r.json().get("bank", {}).get("upi_id") == "test@upi"
        rec("PUT /profile upi_id+OTP saves upi_id", ok, f"status={r.status_code} body={r.text[:300]}")

    # === Admin flow ===
    ADMIN_EMAIL = "ankurpal7515@gmail.com"
    ADMIN_PASS = "1234Ankur!"

    r = requests.post(f"{BASE}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASS}, timeout=15)
    ok = r.status_code == 200 and r.json().get("user", {}).get("role") == "admin"
    rec("Admin login", ok, f"status={r.status_code} body={r.text[:200]}")
    admin_token = r.json().get("token") if r.status_code == 200 else None
    AH = {"Authorization": f"Bearer {admin_token}"} if admin_token else {}

    # 11. Admin delete ad (seed via mongo)
    ad_id = f"testad-{uuid.uuid4().hex[:8]}"
    client = AsyncIOMotorClient(MONGO_URL)
    dbm = client[DB_NAME]
    await dbm.ads.insert_one({
        "id": ad_id, "reseller_id": "rid", "reseller_name": "R", "ebook_id": "eid",
        "ebook_title": "T", "tagline": "buy me", "is_active": True, "clicks": 0,
        "conversions": 0, "created_at": "2025-01-01"
    })
    r = requests.delete(f"{BASE}/admin/ads/{ad_id}", headers=AH, timeout=15)
    ok = r.status_code == 200
    still = await dbm.ads.find_one({"id": ad_id})
    rec("Admin DELETE /admin/ads/{id} removes ad", ok and still is None, f"status={r.status_code} still={still}")
    client.close()

    # 12. Admin PUT /admin/account wrong current_password -> 401
    r = requests.put(f"{BASE}/admin/account", json={"current_password": "wrongpass"}, headers=AH, timeout=15)
    ok = r.status_code == 401
    rec("Admin PUT /admin/account wrong pass -> 401", ok, f"status={r.status_code} body={r.text[:200]}")

    # 13. Admin change password
    r = requests.put(f"{BASE}/admin/account", json={
        "current_password": ADMIN_PASS, "new_password": "NewPass123!"
    }, headers=AH, timeout=15)
    ok = r.status_code == 200 and "token" in r.json()
    rec("Admin PUT /admin/account correct pass -> new token", ok, f"status={r.status_code} body={r.text[:200]}")

    # Login with new pass
    r = requests.post(f"{BASE}/auth/login", json={"email": ADMIN_EMAIL, "password": "NewPass123!"}, timeout=15)
    ok = r.status_code == 200
    rec("Admin login with new password works", ok, f"status={r.status_code}")
    admin_token2 = r.json().get("token") if ok else admin_token

    # Reset password
    r = requests.put(f"{BASE}/admin/account", json={
        "current_password": "NewPass123!", "new_password": ADMIN_PASS
    }, headers={"Authorization": f"Bearer {admin_token2}"}, timeout=15)
    rec("Reset admin password back", r.status_code == 200, f"status={r.status_code}")
    admin_token3 = r.json().get("token") if r.status_code == 200 else admin_token2

    # 14. Admin change email + revert
    new_email = f"admin_temp_{uuid.uuid4().hex[:6]}@example.com"
    r = requests.put(f"{BASE}/admin/account", json={
        "current_password": ADMIN_PASS, "email": new_email
    }, headers={"Authorization": f"Bearer {admin_token3}"}, timeout=15)
    ok = r.status_code == 200 and r.json().get("user", {}).get("email") == new_email
    rec("Admin PUT /admin/account change email", ok, f"status={r.status_code} body={r.text[:200]}")
    admin_token4 = r.json().get("token") if r.status_code == 200 else admin_token3

    # Revert email
    r = requests.put(f"{BASE}/admin/account", json={
        "current_password": ADMIN_PASS, "email": ADMIN_EMAIL
    }, headers={"Authorization": f"Bearer {admin_token4}"}, timeout=15)
    ok = r.status_code == 200 and r.json().get("user", {}).get("email") == ADMIN_EMAIL
    rec("Revert admin email", ok, f"status={r.status_code} body={r.text[:200]}")

    # === Regression ===
    r = requests.get(f"{BASE}/plans", timeout=15)
    body = r.json() if r.status_code == 200 else {}
    ok = r.status_code == 200 and isinstance(body, dict) and len(body) == 4
    rec("GET /plans returns dict of 4", ok, f"status={r.status_code} body={r.text[:200]}")

    r = requests.get(f"{BASE}/ebooks", timeout=15)
    rec("GET /ebooks", r.status_code == 200, f"status={r.status_code}")

    if admin_token:
        r = requests.get(f"{BASE}/admin/dashboard", headers={"Authorization": f"Bearer {admin_token4 or admin_token}"}, timeout=15)
        rec("GET /admin/dashboard", r.status_code == 200, f"status={r.status_code} body={r.text[:200]}")

    print("\n==== SUMMARY ====")
    print(f"PASSED: {len(results['passed'])}")
    print(f"FAILED: {len(results['failed'])}")
    for f in results["failed"]:
        print(f"  - {f['name']}: {f['evidence']}")

    with open("/tmp/phase_a_results.json", "w") as f:
        json.dump(results, f, indent=2)


asyncio.run(main())
