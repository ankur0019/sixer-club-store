"""Re-test the 4 failing tests with corrected test code."""
import uuid, requests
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
seller_email = f"sf_{uniq}@test.com"
reseller_email = f"rf_{uniq}@test.com"

r = api("POST", "/auth/signup", json={"email":seller_email,"name":"S","password":"Pass123!","role":"seller","accepted_terms":True})
seller_tok = r.json().get("token")
r = api("POST", "/auth/signup", json={"email":reseller_email,"name":"R","password":"Pass123!","role":"reseller","accepted_terms":True})
reseller_tok = r.json().get("token")

# Seed seller sub
sd = db.users.find_one({"email": seller_email})
rd = db.users.find_one({"email": reseller_email})
db.users.update_one({"id":sd["id"]},{"$set":{"subscription_active":True,"subscription_plan":"growth","ebook_upload_limit":10}})

# Upload ebook
pdf_bytes = b"%PDF-1.4\n%%EOF"
files = {"cover":("c.png",b"\x89PNG\r\n"+b"0"*100,"image/png"), "file":("b.pdf",pdf_bytes,"application/pdf")}
data = {"title":"MyBook","author":"A","description":"D","price":"99","category":"General"}
r = requests.post(BASE+"/ebooks", headers={"Authorization": f"Bearer {seller_tok}"}, data=data, files=files, timeout=30)
ebook_id = r.json().get("id") if r.status_code==200 else None
print("ebook_id:", ebook_id, "status:", r.status_code)

# Retest 1: withdraw no bank -> 400 (uses Form)
r = requests.post(BASE+"/withdraw", data={"amount":1}, headers={"Authorization": f"Bearer {reseller_tok}"}, timeout=15)
rec("withdraw_no_bank_400", r.status_code==400, f"{r.status_code} {r.text[:150]}")

# Save bank
r = api("PUT", "/profile", json={"account_holder":"R","account_number":"999","bank_name":"SBI","ifsc":"SBIN0001"}, headers={"Authorization": f"Bearer {reseller_tok}"})
print("profile save:", r.status_code)

# Retest 2: withdraw exceeds balance (0 earnings)
r = requests.post(BASE+"/withdraw", data={"amount":1}, headers={"Authorization": f"Bearer {reseller_tok}"}, timeout=15)
rec("withdraw_exceeds_balance_400", r.status_code==400, f"{r.status_code} {r.text[:150]}")

# Seed earnings
db.users.update_one({"id":rd["id"]},{"$set":{"total_earnings":100.0}})

# Retest 3: withdraw create ok
r = requests.post(BASE+"/withdraw", data={"amount":10}, headers={"Authorization": f"Bearer {reseller_tok}"}, timeout=15)
wid = r.json().get("id") if r.status_code==200 else None
rec("withdraw_create_ok", r.status_code==200 and bool(wid), f"{r.status_code} {r.text[:250]}")

# Retest 4: ebook edit owner - verify via GET
if ebook_id:
    r = api("PUT", f"/ebooks/{ebook_id}", json={"price":199,"title":"New Title"}, headers={"Authorization": f"Bearer {seller_tok}"})
    if r.status_code==200:
        g = api("GET", f"/ebooks/{ebook_id}")
        gj = g.json() if g.status_code==200 else {}
        rec("ebook_edit_owner_verified", gj.get("price")==199 and gj.get("title")=="New Title", f"got price={gj.get('price')} title={gj.get('title')}")
    else:
        rec("ebook_edit_owner_verified", False, f"{r.status_code} {r.text[:150]}")

# Cleanup
try:
    for em in [seller_email, reseller_email]:
        u = db.users.find_one({"email": em})
        if u:
            db.ebooks.delete_many({"seller_id": u["id"]})
            db.withdrawals.delete_many({"user_id": u["id"]})
            db.users.delete_one({"id": u["id"]})
except: pass

print("\nRESULTS")
print("Passed:", len(results["passed"]))
print("Failed:", len(results["failed"]))
for f in results["failed"]:
    print("  X", f)
