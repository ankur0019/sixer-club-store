"""LibroEarn backend smoke test."""
import os, sys, json, uuid, requests
from pymongo import MongoClient

BASE = "https://reseller-hub-179.preview.emergentagent.com/api"
MONGO = "mongodb://localhost:27017"
DB = "libroearn_db"

results = {"passed": [], "failed": []}

def rec(name, ok, detail=""):
    (results["passed"] if ok else results["failed"]).append(f"{name} :: {detail}")
    print(("PASS " if ok else "FAIL "), name, "-", detail)

def api(method, path, **kw):
    return requests.request(method, BASE+path, timeout=15, **kw)

# 1. Health
r = api("GET", "/")
rec("health_root", r.status_code == 200 and "LibroEarn" in r.text, f"{r.status_code}")

# 2. Admin login
r = api("POST", "/auth/login", json={"email":"ankurpal7515@gmail.com","password":"1234Ankur!"})
admin_tok = None
if r.status_code == 200:
    j = r.json()
    admin_tok = j.get("token")
    rec("admin_login", j.get("user",{}).get("role")=="admin" and bool(admin_tok), f"role={j.get('user',{}).get('role')}")
else:
    rec("admin_login", False, f"{r.status_code} {r.text[:120]}")

# 3+4. Signup seller/reseller (use unique emails)
uniq = uuid.uuid4().hex[:8]
seller_email = f"seller_{uniq}@test.com"
reseller_email = f"reseller_{uniq}@test.com"

r = api("POST", "/auth/signup", json={"email":seller_email,"name":"S","password":"Pass123!","role":"seller"})
seller_tok = r.json().get("token") if r.status_code==200 else None
rec("signup_seller", r.status_code==200 and seller_tok, f"{r.status_code}")

r = api("POST", "/auth/signup", json={"email":reseller_email,"name":"R","password":"Pass123!","role":"reseller"})
reseller_tok = r.json().get("token") if r.status_code==200 else None
rec("signup_reseller", r.status_code==200 and reseller_tok, f"{r.status_code}")

# 5. Duplicate signup
r = api("POST", "/auth/signup", json={"email":seller_email,"name":"S","password":"Pass123!","role":"seller"})
rec("duplicate_signup_400", r.status_code==400, f"{r.status_code}")

# 6. /auth/me
r = api("GET", "/auth/me", headers={"Authorization": f"Bearer {seller_tok}"})
rec("me_with_token", r.status_code==200 and r.json().get("email")==seller_email, f"{r.status_code}")
r = api("GET", "/auth/me")
rec("me_no_token_401", r.status_code in (401,403), f"{r.status_code}")

# 7. Plans
r = api("GET", "/plans")
plans = r.json() if r.status_code==200 else {}
ok = (plans.get("growth",{}).get("amount")==199 and plans.get("premium",{}).get("amount")==349 
      and plans.get("premium_pro",{}).get("amount")==1499 and plans.get("reseller_monthly",{}).get("amount")==19)
rec("plans_catalog", ok, f"{r.status_code} plans={list(plans.keys())}")

# 8. Seller subscribe order
r = api("POST", "/subscribe/create-order?plan=growth", headers={"Authorization": f"Bearer {seller_tok}"})
if r.status_code==200:
    j=r.json()
    rec("seller_sub_order", j.get("amount")==19900 and j.get("order_id"), f"amt={j.get('amount')}")
else:
    rec("seller_sub_order", False, f"{r.status_code} {r.text[:200]}")

# 9. Reseller cannot buy seller plan
r = api("POST", "/subscribe/create-order?plan=growth", headers={"Authorization": f"Bearer {reseller_tok}"})
rec("reseller_cant_buy_growth_403", r.status_code==403, f"{r.status_code}")

# 10. Seller cannot buy reseller_monthly
r = api("POST", "/subscribe/create-order?plan=reseller_monthly", headers={"Authorization": f"Bearer {seller_tok}"})
rec("seller_cant_buy_reseller_403", r.status_code==403, f"{r.status_code}")

# 11. Ebook upload without subscription -> 402
files = {"cover": ("c.png", b"x", "image/png")}
data = {"title":"T","author":"A","description":"D","price":"99","category":"General"}
r = requests.post(BASE+"/ebooks", headers={"Authorization": f"Bearer {seller_tok}"}, data=data, files=files, timeout=15)
rec("upload_no_sub_402", r.status_code==402, f"{r.status_code} {r.text[:120]}")

# 12+13. Seed subscription in DB to test upload/limit
mc = MongoClient(MONGO)
users = mc[DB].users
ebooks = mc[DB].ebooks
seller_doc = users.find_one({"email": seller_email})
if seller_doc:
    users.update_one({"id":seller_doc["id"]}, {"$set":{"subscription_active":True,"subscription_plan":"growth","ebook_upload_limit":10}})
    # Insert 10 ebooks directly to test limit
    from datetime import datetime, timezone
    for i in range(10):
        ebooks.insert_one({"id":str(uuid.uuid4()),"seller_id":seller_doc["id"],"seller_name":"S","title":f"B{i}","author":"A","description":"d","price":10.0,"category":"General","total_sales":0,"total_revenue":0.0,"is_active":True,"created_at":datetime.now(timezone.utc).isoformat(),"cover_url":None,"file_path":None})
    # 11th upload should fail 403
    r = requests.post(BASE+"/ebooks", headers={"Authorization": f"Bearer {seller_tok}"}, data=data, files=files, timeout=15)
    ok = r.status_code==403 and "upgrade" in r.text.lower()
    rec("upload_limit_403", ok, f"{r.status_code} {r.text[:150]}")
else:
    rec("upload_limit_403", False, "seller doc not found")

# 14. List ebooks
r = api("GET", "/ebooks")
rec("list_ebooks", r.status_code==200 and isinstance(r.json(), list), f"{r.status_code} count={len(r.json()) if r.status_code==200 else 'n/a'}")

# 15. Get specific ebook
one = ebooks.find_one({"seller_id": seller_doc["id"], "is_active": True}) if seller_doc else None
if one:
    r = api("GET", f"/ebooks/{one['id']}")
    rec("get_ebook", r.status_code==200 and r.json().get("id")==one["id"], f"{r.status_code}")
    # 16. Purchase create-order (as reseller buying)
    r = requests.post(BASE+"/purchase/create-order", headers={"Authorization": f"Bearer {reseller_tok}"}, data={"ebook_id": one["id"]}, timeout=15)
    ok = r.status_code==200 and r.json().get("order_id")
    rec("purchase_create_order", ok, f"{r.status_code} {r.text[:120]}")
    # 17. Duplicate purchase - simulate by marking paid then re-order
    from pymongo import MongoClient as _M
    mc[DB].purchases.update_many({"ebook_id":one["id"],"buyer_id":reseller_doc_id if False else None}, {"$set":{}})
    # mark first purchase as paid
    mc[DB].purchases.update_one({"ebook_id":one["id"]}, {"$set":{"status":"paid"}})
    r = requests.post(BASE+"/purchase/create-order", headers={"Authorization": f"Bearer {reseller_tok}"}, data={"ebook_id": one["id"]}, timeout=15)
    rec("duplicate_purchase_400", r.status_code==400, f"{r.status_code}")

# 18. Seller dashboard
r = api("GET", "/dashboard/seller", headers={"Authorization": f"Bearer {seller_tok}"})
if r.status_code==200:
    j=r.json()
    keys = {"total_sales","earning_today","earning_7d","earning_lifetime","upload_limit","subscription_plan"}
    rec("seller_dashboard", keys.issubset(j.keys()), f"keys={list(j.keys())}")
else:
    rec("seller_dashboard", False, f"{r.status_code}")

# 19. Reseller dashboard
r = api("GET", "/dashboard/reseller", headers={"Authorization": f"Bearer {reseller_tok}"})
rec("reseller_dashboard", r.status_code==200, f"{r.status_code}")

# 20. Admin dashboard
r = api("GET", "/dashboard/admin", headers={"Authorization": f"Bearer {admin_tok}"})
rec("admin_dashboard", r.status_code==200 and "commission_lifetime" in r.json(), f"{r.status_code}")

# 21. Role guards
r = api("GET", "/dashboard/seller", headers={"Authorization": f"Bearer {reseller_tok}"})
rec("reseller_blocked_seller_dash_403", r.status_code==403, f"{r.status_code}")
r = api("GET", "/dashboard/reseller", headers={"Authorization": f"Bearer {seller_tok}"})
rec("seller_blocked_reseller_dash_403", r.status_code==403, f"{r.status_code}")

# 22. Leaderboards
r = api("GET", "/leaderboard/sellers"); rec("lb_sellers", r.status_code==200 and isinstance(r.json(),list), f"{r.status_code}")
r = api("GET", "/leaderboard/resellers"); rec("lb_resellers", r.status_code==200 and isinstance(r.json(),list), f"{r.status_code}")

# 23. Ads: reseller no sub -> 402
r = requests.post(BASE+"/ads", headers={"Authorization": f"Bearer {reseller_tok}"}, json={"ebook_id": one["id"] if one else "x", "tagline":"t"}, timeout=15)
rec("ad_no_sub_402", r.status_code==402, f"{r.status_code} {r.text[:120]}")
# Now activate reseller sub, try ad without purchase -> 403
reseller_doc = users.find_one({"email": reseller_email})
if reseller_doc:
    users.update_one({"id":reseller_doc["id"]}, {"$set":{"subscription_active":True,"subscription_plan":"reseller_monthly"}})
    # Create fresh ebook (not purchased by this reseller). But we marked earlier purchase paid; use another ebook.
    other = ebooks.find_one({"seller_id": seller_doc["id"], "id": {"$ne": one["id"]}})
    if other:
        r = requests.post(BASE+"/ads", headers={"Authorization": f"Bearer {reseller_tok}"}, json={"ebook_id": other["id"], "tagline":"t"}, timeout=15)
        rec("ad_no_purchase_403", r.status_code==403, f"{r.status_code} {r.text[:120]}")

# 24. Admin lists
for path in ["/admin/users","/admin/ebooks","/admin/purchases","/admin/subscriptions","/admin/ads","/admin/logs"]:
    r = api("GET", path, headers={"Authorization": f"Bearer {admin_tok}"})
    rec(f"admin_get_{path}", r.status_code==200 and isinstance(r.json(),list), f"{r.status_code}")

# 25. Admin delete user (seller test user)
if seller_doc:
    r = requests.delete(BASE+f"/admin/users/{seller_doc['id']}", headers={"Authorization": f"Bearer {admin_tok}"}, timeout=15)
    rec("admin_delete_user", r.status_code==200, f"{r.status_code}")

# 26. Admin cannot delete admin
admin_doc = users.find_one({"email":"ankurpal7515@gmail.com"})
if admin_doc:
    r = requests.delete(BASE+f"/admin/users/{admin_doc['id']}", headers={"Authorization": f"Bearer {admin_tok}"}, timeout=15)
    rec("admin_cant_delete_admin_400", r.status_code==400, f"{r.status_code}")

# 27. Chat history
if one:
    r = api("GET", f"/chat/{one['id']}")
    rec("chat_history", r.status_code==200 and isinstance(r.json(),list), f"{r.status_code}")

# 28. Razorpay signature verify - invalid
r = requests.post(BASE+"/subscribe/verify", headers={"Authorization": f"Bearer {reseller_tok}"},
                  data={"order_id":"ord_fake","payment_id":"pay_fake","signature":"bad"}, timeout=15)
rec("sub_verify_bad_sig_400", r.status_code==400, f"{r.status_code}")

# Cleanup
try:
    users.delete_one({"email": reseller_email})
    ebooks.delete_many({"seller_id": seller_doc["id"] if seller_doc else "none"})
except: pass

print("\n=== SUMMARY ===")
print(f"PASSED: {len(results['passed'])}")
print(f"FAILED: {len(results['failed'])}")
for f in results["failed"]:
    print("  X", f)

with open("/tmp/backend_results.json","w") as fp:
    json.dump(results, fp, indent=2)
