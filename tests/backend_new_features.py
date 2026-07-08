"""LibroEarn NEW FEATURES backend test - iteration for T&C, plans admin, PDF upload, profile/bank/avatar/withdraw, ebook edit/delete, author page."""
import uuid, requests, json
from pymongo import MongoClient

BASE = "https://reseller-hub-179.preview.emergentagent.com/api"
mc = MongoClient("mongodb://localhost:27017")
db = mc["libroearn_db"]

results = {"passed": [], "failed": []}
def rec(name, ok, detail=""):
    (results["passed"] if ok else results["failed"]).append(f"{name} :: {detail}")
    print(("PASS" if ok else "FAIL"), name, "-", detail[:200])

def api(method, path, **kw):
    return requests.request(method, BASE+path, timeout=20, **kw)

uniq = uuid.uuid4().hex[:8]
seller_email = f"seller_{uniq}@test.com"
reseller_email = f"reseller_{uniq}@test.com"
other_email = f"other_{uniq}@test.com"

# 1. T&C required
r = api("POST", "/auth/signup", json={"email":seller_email,"name":"S","password":"Pass123!","role":"seller","accepted_terms":False})
rec("signup_tc_false_400", r.status_code==400, f"{r.status_code} {r.text[:150]}")

# 2. Signup with accepted_terms true
r = api("POST", "/auth/signup", json={"email":seller_email,"name":"Seller","password":"Pass123!","role":"seller","accepted_terms":True})
seller_tok = r.json().get("token") if r.status_code==200 else None
rec("signup_tc_true_ok", r.status_code==200 and bool(seller_tok), f"{r.status_code} {r.text[:200]}")

r = api("POST", "/auth/signup", json={"email":reseller_email,"name":"Reseller","password":"Pass123!","role":"reseller","accepted_terms":True})
reseller_tok = r.json().get("token") if r.status_code==200 else None
rec("signup_reseller_ok", r.status_code==200 and bool(reseller_tok), f"{r.status_code}")

r = api("POST", "/auth/signup", json={"email":other_email,"name":"Other","password":"Pass123!","role":"seller","accepted_terms":True})
other_tok = r.json().get("token") if r.status_code==200 else None
rec("signup_other_seller_ok", r.status_code==200 and bool(other_tok), f"{r.status_code}")

# 3. Admin login
r = api("POST", "/auth/login", json={"email":"ankurpal7515@gmail.com","password":"1234Ankur!"})
admin_tok = r.json().get("token") if r.status_code==200 else None
rec("admin_login", bool(admin_tok) and r.json().get("user",{}).get("role")=="admin", f"{r.status_code}")

# 4. GET /api/plans
r = api("GET", "/plans")
plans = r.json() if r.status_code==200 else {}
expected_keys = {"growth","premium","premium_pro","reseller_monthly"}
ok = r.status_code==200 and expected_keys.issubset(set(plans.keys())) and all("amount" in plans[k] and "limit" in plans[k] for k in expected_keys)
rec("plans_get", ok, f"{r.status_code} keys={list(plans.keys())}")

# 5. Admin update plan
r = api("PUT", "/admin/plans/growth", json={"amount":249,"limit":15,"duration_days":365}, headers={"Authorization": f"Bearer {admin_tok}"})
rec("admin_update_plan", r.status_code==200, f"{r.status_code} {r.text[:200]}")

# 6. Verify plan updated
r = api("GET", "/plans")
p = r.json().get("growth", {}) if r.status_code==200 else {}
rec("plans_reflect_update", p.get("amount")==249 and p.get("limit")==15, f"growth={p}")

# Reset to original
api("PUT", "/admin/plans/growth", json={"amount":199,"limit":10,"duration_days":365}, headers={"Authorization": f"Bearer {admin_tok}"})

# 7. Seed subscription for seller & other
sd = db.users.find_one({"email": seller_email})
od = db.users.find_one({"email": other_email})
rd = db.users.find_one({"email": reseller_email})
if sd:
    db.users.update_one({"id":sd["id"]},{"$set":{"subscription_active":True,"subscription_plan":"growth","ebook_upload_limit":10}})
if od:
    db.users.update_one({"id":od["id"]},{"$set":{"subscription_active":True,"subscription_plan":"growth","ebook_upload_limit":10}})

# 8. CRITICAL: PDF UPLOAD
pdf_bytes = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF"
files = {
    "cover": ("c.png", b"\x89PNG\r\n\x1a\n"+b"0"*100, "image/png"),
    "file": ("book.pdf", pdf_bytes, "application/pdf"),
}
data = {"title":"MyBook","author":"Auth","description":"Desc","price":"99","category":"General"}
r = requests.post(BASE+"/ebooks", headers={"Authorization": f"Bearer {seller_tok}"}, data=data, files=files, timeout=30)
ebook_id = None
if r.status_code==200:
    j = r.json()
    ebook_id = j.get("id")
    rec("pdf_upload_CRITICAL", bool(j.get("file_path")), f"file_path={j.get('file_path')}")
else:
    rec("pdf_upload_CRITICAL", False, f"{r.status_code} {r.text[:400]}")

# 9. PUT /api/profile
prof = {"name":"Seller Updated","bio":"my bio","account_holder":"Seller X","account_number":"1234567890","bank_name":"HDFC","ifsc":"HDFC0001234"}
r = api("PUT", "/profile", json=prof, headers={"Authorization": f"Bearer {seller_tok}"})
if r.status_code==200:
    j=r.json()
    bank = j.get("bank") or {}
    rec("profile_update", j.get("bio")=="my bio" and bank.get("account_number")=="1234567890", f"bank={bank}")
else:
    rec("profile_update", False, f"{r.status_code} {r.text[:200]}")

# 10. Avatar upload
r = requests.post(BASE+"/profile/avatar",
                  headers={"Authorization": f"Bearer {seller_tok}"},
                  files={"file":("a.png", b"\x89PNG\r\n\x1a\n"+b"0"*200,"image/png")}, timeout=20)
avatar_ok = r.status_code==200 and r.json().get("avatar_path")
rec("avatar_upload", bool(avatar_ok), f"{r.status_code} {r.text[:200]}")

# 11. GET avatar file
if sd:
    r = requests.get(BASE+f"/files/avatar/{sd['id']}", timeout=15)
    rec("avatar_get", r.status_code==200 and len(r.content)>0, f"{r.status_code} bytes={len(r.content)}")

# 12. Withdraw no bank -> 400
r = api("POST", "/withdraw", json={"amount":1}, headers={"Authorization": f"Bearer {reseller_tok}"})
rec("withdraw_no_bank_400", r.status_code==400, f"{r.status_code} {r.text[:150]}")

# 12b. Save bank for reseller, then try withdraw with 0 earnings
api("PUT", "/profile", json={"account_holder":"R","account_number":"999","bank_name":"SBI","ifsc":"SBIN0001"}, headers={"Authorization": f"Bearer {reseller_tok}"})
r = api("POST", "/withdraw", json={"amount":1}, headers={"Authorization": f"Bearer {reseller_tok}"})
rec("withdraw_exceeds_balance_400", r.status_code==400, f"{r.status_code} {r.text[:150]}")

# Seed earnings for reseller and try withdraw success
if rd:
    db.users.update_one({"id":rd["id"]},{"$set":{"total_earnings":100.0}})
r = api("POST", "/withdraw", json={"amount":10}, headers={"Authorization": f"Bearer {reseller_tok}"})
withdraw_id = r.json().get("id") if r.status_code==200 else None
rec("withdraw_create_ok", r.status_code==200 and bool(withdraw_id), f"{r.status_code} {r.text[:200]}")

# 13. GET /api/withdraw/mine
r = api("GET", "/withdraw/mine", headers={"Authorization": f"Bearer {reseller_tok}"})
rec("withdraw_mine", r.status_code==200 and isinstance(r.json(), list), f"{r.status_code} count={len(r.json()) if r.status_code==200 else 'n/a'}")

# 14. GET /api/admin/withdrawals
r = api("GET", "/admin/withdrawals", headers={"Authorization": f"Bearer {admin_tok}"})
rec("admin_withdrawals_list", r.status_code==200 and isinstance(r.json(), list), f"{r.status_code}")

# 15. POST /api/admin/withdrawals/{id} approve
if withdraw_id:
    r = api("POST", f"/admin/withdrawals/{withdraw_id}", json={"status":"approved"}, headers={"Authorization": f"Bearer {admin_tok}"})
    rec("admin_approve_withdrawal", r.status_code==200, f"{r.status_code} {r.text[:200]}")

# 16. PUT /api/ebooks/{id} as owner
if ebook_id:
    r = api("PUT", f"/ebooks/{ebook_id}", json={"price":199,"title":"New Title"}, headers={"Authorization": f"Bearer {seller_tok}"})
    ok = r.status_code==200 and r.json().get("price")==199 and r.json().get("title")=="New Title"
    rec("ebook_edit_owner", ok, f"{r.status_code} {r.text[:200]}")

    # 17. PUT non-owner -> 403
    r = api("PUT", f"/ebooks/{ebook_id}", json={"price":11}, headers={"Authorization": f"Bearer {other_tok}"})
    rec("ebook_edit_nonowner_403", r.status_code==403, f"{r.status_code} {r.text[:150]}")

    # 18. DELETE by owner
    r = api("DELETE", f"/ebooks/{ebook_id}", headers={"Authorization": f"Bearer {seller_tok}"})
    rec("ebook_delete_owner", r.status_code==200, f"{r.status_code} {r.text[:200]}")
    doc = db.ebooks.find_one({"id":ebook_id})
    rec("ebook_delete_inactive", bool(doc) and doc.get("is_active")==False, f"is_active={doc.get('is_active') if doc else 'none'}")

# 19. Author page endpoint
if sd:
    r = api("GET", f"/authors/{sd['id']}")
    if r.status_code==200:
        j=r.json()
        keys = {"author","ebooks","total_sales","total_books"}
        rec("author_page", keys.issubset(j.keys()), f"keys={list(j.keys())}")
    else:
        rec("author_page", False, f"{r.status_code} {r.text[:200]}")

# 20. Existing endpoints still work
r = api("GET", "/dashboard/seller", headers={"Authorization": f"Bearer {seller_tok}"})
rec("dashboard_seller_still_works", r.status_code==200, f"{r.status_code}")
r = api("GET", "/dashboard/reseller", headers={"Authorization": f"Bearer {reseller_tok}"})
rec("dashboard_reseller_still_works", r.status_code==200, f"{r.status_code}")
r = api("GET", "/dashboard/admin", headers={"Authorization": f"Bearer {admin_tok}"})
rec("dashboard_admin_still_works", r.status_code==200, f"{r.status_code}")
r = api("GET", "/leaderboard/sellers")
rec("lb_sellers_ok", r.status_code==200, f"{r.status_code}")
r = api("GET", "/leaderboard/resellers")
rec("lb_resellers_ok", r.status_code==200, f"{r.status_code}")
r = api("GET", "/ebooks")
rec("list_ebooks_ok", r.status_code==200, f"{r.status_code}")

# Cleanup
try:
    for em in [seller_email, reseller_email, other_email]:
        u = db.users.find_one({"email": em})
        if u:
            db.ebooks.delete_many({"seller_id": u["id"]})
            db.withdrawals.delete_many({"user_id": u["id"]})
            db.users.delete_one({"id": u["id"]})
except Exception as e:
    print("cleanup err", e)

print("\n=== SUMMARY ===")
print(f"PASSED: {len(results['passed'])}")
print(f"FAILED: {len(results['failed'])}")
for f in results["failed"]:
    print("  X", f)
with open("/tmp/new_feature_results.json","w") as fp:
    json.dump(results, fp, indent=2)
