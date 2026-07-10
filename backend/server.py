"""LibroEarn - FastAPI Backend"""
from fastapi import FastAPI, APIRouter, HTTPException, Depends, UploadFile, File, Form, WebSocket, WebSocketDisconnect, Response, Query
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import uuid
import hmac
import hashlib
from pathlib import Path
from datetime import datetime, timezone, timedelta
from typing import List, Optional

import razorpay

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

from models import (
    User, SignupPayload, LoginPayload, UserPublic,
    Ebook, EbookCreate, Purchase, SubscriptionOrder,
    Ad, AdCreate, ChatMessage, LogEntry, PLAN_CATALOG,
    WithdrawRequest, BankAccount,
)
from pydantic import BaseModel, EmailStr
from auth import hash_password, verify_password, create_access_token, get_current_user_payload, require_role, decode_token
from storage import init_storage, put_object, get_object, APP_NAME
from ws_manager import manager
from email_otp import create_and_send_otp, verify_otp

# --- Setup ---
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

RAZORPAY_KEY_ID = os.environ['RAZORPAY_KEY_ID']
RAZORPAY_KEY_SECRET = os.environ['RAZORPAY_KEY_SECRET']
COMMISSION = float(os.environ.get('PLATFORM_COMMISSION_RATE', '0.15'))

razor = razorpay.Client(auth=(RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET))

app = FastAPI(title="LibroEarn API")
api = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger("libroearn")


async def log_action(action: str, actor_id: Optional[str] = None, actor_email: Optional[str] = None, detail: str = ""):
    entry = LogEntry(action=action, actor_id=actor_id, actor_email=actor_email, detail=detail)
    await db.logs.insert_one(entry.model_dump())


def user_to_public(u: dict) -> UserPublic:
    data = {k: u.get(k) for k in UserPublic.model_fields.keys()}
    if data.get("bio") is None:
        data["bio"] = ""
    return UserPublic(**data)


# --- Startup ---
@app.on_event("startup")
async def startup():
    # Seed admin
    admin_email = os.environ['ADMIN_EMAIL']
    admin_pass = os.environ['ADMIN_PASSWORD']
    admin_name = os.environ.get('ADMIN_NAME', 'Admin')
    existing = await db.users.find_one({"email": admin_email})
    if not existing:
        u = User(email=admin_email, name=admin_name, password_hash=hash_password(admin_pass), role="admin",
                 subscription_active=True, ebook_upload_limit=9999, accepted_terms_at=datetime.now(timezone.utc).isoformat())
        await db.users.insert_one(u.model_dump())
        logger.info(f"Admin seeded: {admin_email}")
    else:
        await db.users.update_one(
            {"email": admin_email},
            {"$set": {"password_hash": hash_password(admin_pass), "role": "admin", "subscription_active": True, "ebook_upload_limit": 9999}}
        )
        logger.info(f"Admin resynced: {admin_email}")
    # Seed plan config from static catalog if empty
    for key, cfg in PLAN_CATALOG.items():
        existing_plan = await db.plans.find_one({"key": key})
        if not existing_plan:
            await db.plans.insert_one({"key": key, **cfg})
    # Storage init - best effort
    try:
        init_storage()
    except Exception as e:
        logger.warning(f"Storage init deferred: {e}")


async def get_plan(key: str) -> dict:
    doc = await db.plans.find_one({"key": key}, {"_id": 0})
    if doc:
        return doc
    return PLAN_CATALOG.get(key)


@app.on_event("shutdown")
async def shutdown():
    client.close()


# --- AUTH ---
@api.post("/auth/request-signup-otp")
async def request_signup_otp(email: str = Form(...)):
    exists = await db.users.find_one({"email": email})
    if exists:
        raise HTTPException(status_code=400, detail="Email already registered")
    await create_and_send_otp(db, email, "signup")
    return {"ok": True, "message": "Verification code sent to your email"}


@api.post("/auth/signup")
async def signup(payload: SignupPayload):
    if payload.role not in ("seller", "reseller"):
        raise HTTPException(status_code=400, detail="Invalid role")
    if not payload.accepted_terms:
        raise HTTPException(status_code=400, detail="You must accept the Terms & Privacy Policy")
    if not getattr(payload, "otp_code", None):
        raise HTTPException(status_code=400, detail="Email verification OTP required")
    ok = await verify_otp(db, payload.email, "signup", payload.otp_code)
    if not ok:
        raise HTTPException(status_code=400, detail="Invalid or expired verification code")
    exists = await db.users.find_one({"email": payload.email})
    if exists:
        raise HTTPException(status_code=400, detail="Email already registered")
    u = User(
        email=payload.email, name=payload.name,
        password_hash=hash_password(payload.password), role=payload.role,
        accepted_terms_at=datetime.now(timezone.utc).isoformat(),
    )
    await db.users.insert_one(u.model_dump())
    await log_action("signup", u.id, u.email, f"Role: {u.role}")
    token = create_access_token(u.id, u.role, u.email)
    return {"token": token, "user": user_to_public(u.model_dump()).model_dump()}


@api.delete("/admin/ads/{ad_id}")
async def admin_delete_ad(ad_id: str, payload: dict = Depends(require_role("admin"))):
    await db.ads.delete_one({"id": ad_id})
    await log_action("admin_ad_deleted", payload["sub"], payload["email"], ad_id)
    return {"ok": True}


class AdminAccountUpdate(BaseModel):
    email: Optional[EmailStr] = None
    current_password: str
    new_password: Optional[str] = None


@api.put("/admin/account")
async def admin_update_account(body: AdminAccountUpdate, payload: dict = Depends(require_role("admin"))):
    u = await db.users.find_one({"id": payload["sub"]}, {"_id": 0})
    if not verify_password(body.current_password, u["password_hash"]):
        raise HTTPException(status_code=401, detail="Current password incorrect")
    updates = {}
    if body.email and body.email != u["email"]:
        if await db.users.find_one({"email": body.email}):
            raise HTTPException(status_code=400, detail="Email already in use")
        updates["email"] = body.email
    if body.new_password:
        if len(body.new_password) < 6:
            raise HTTPException(status_code=400, detail="Password must be 6+ characters")
        updates["password_hash"] = hash_password(body.new_password)
    if updates:
        await db.users.update_one({"id": payload["sub"]}, {"$set": updates})
    await log_action("admin_account_updated", payload["sub"], payload["email"], f"fields: {list(updates.keys())}")
    new_email = updates.get("email", u["email"])
    token = create_access_token(payload["sub"], "admin", new_email)
    u2 = await db.users.find_one({"id": payload["sub"]}, {"_id": 0})
    return {"token": token, "user": user_to_public(u2).model_dump()}


@api.post("/auth/login")
async def login(payload: LoginPayload):
    doc = await db.users.find_one({"email": payload.email}, {"_id": 0})
    if not doc or not verify_password(payload.password, doc["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    token = create_access_token(doc["id"], doc["role"], doc["email"])
    await log_action("login", doc["id"], doc["email"])
    return {"token": token, "user": user_to_public(doc).model_dump()}


@api.get("/auth/me")
async def me(payload: dict = Depends(get_current_user_payload)):
    doc = await db.users.find_one({"id": payload["sub"]}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="User not found")
    return user_to_public(doc).model_dump()


# --- EBOOKS ---
@api.get("/ebooks")
async def list_ebooks(q: Optional[str] = None, category: Optional[str] = None):
    filt = {"is_active": True}
    if q:
        filt["$or"] = [
            {"title": {"$regex": q, "$options": "i"}},
            {"author": {"$regex": q, "$options": "i"}},
            {"description": {"$regex": q, "$options": "i"}},
        ]
    if category and category != "All":
        filt["category"] = category
    items = await db.ebooks.find(filt, {"_id": 0}).sort("created_at", -1).to_list(500)
    return items


@api.get("/ebooks/{ebook_id}")
async def get_ebook(ebook_id: str):
    doc = await db.ebooks.find_one({"id": ebook_id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Ebook not found")
    return doc


@api.post("/ebooks")
async def create_ebook(
    title: str = Form(...),
    author: str = Form(...),
    description: str = Form(...),
    price: float = Form(...),
    category: str = Form("General"),
    cover: Optional[UploadFile] = File(None),
    file: Optional[UploadFile] = File(None),
    payload: dict = Depends(require_role("seller")),
):
    user_doc = await db.users.find_one({"id": payload["sub"]}, {"_id": 0})
    if not user_doc:
        raise HTTPException(status_code=404, detail="User not found")
    if not user_doc.get("subscription_active"):
        raise HTTPException(status_code=402, detail="Please subscribe to a Seller plan to upload e-books")

    current_count = await db.ebooks.count_documents({"seller_id": user_doc["id"], "is_active": True})
    limit = user_doc.get("ebook_upload_limit", 0)
    if current_count >= limit:
        raise HTTPException(status_code=403, detail="Please upgrade your next plan to upload more e-books")

    cover_path = None
    file_path = None
    try:
        if cover:
            ext = (cover.filename.rsplit(".", 1)[-1] if cover.filename and "." in cover.filename else "png").lower()
            p = f"{APP_NAME}/covers/{user_doc['id']}/{uuid.uuid4()}.{ext}"
            data = await cover.read()
            if len(data) > 15 * 1024 * 1024:
                raise HTTPException(status_code=413, detail="Cover file exceeds 15MB")
            res = put_object(p, data, cover.content_type or "image/png")
            cover_path = res["path"]
        if file:
            ext = (file.filename.rsplit(".", 1)[-1] if file.filename and "." in file.filename else "pdf").lower()
            p = f"{APP_NAME}/ebooks/{user_doc['id']}/{uuid.uuid4()}.{ext}"
            data = await file.read()
            if len(data) > 50 * 1024 * 1024:
                raise HTTPException(status_code=413, detail="E-book file exceeds 50MB")
            res = put_object(p, data, file.content_type or "application/pdf")
            file_path = res["path"]
    except HTTPException:
        raise
    except Exception as e:
        logger.exception(f"Storage upload failed: {e}")
        raise HTTPException(status_code=500, detail=f"File upload failed: {str(e)[:200]}")

    e = Ebook(
        seller_id=user_doc["id"],
        seller_name=user_doc["name"],
        title=title,
        author=author,
        description=description,
        price=price,
        category=category,
        cover_url=cover_path,
        file_path=file_path,
    )
    await db.ebooks.insert_one(e.model_dump())
    await log_action("ebook_created", user_doc["id"], user_doc["email"], f"Title: {title}")
    return e.model_dump()


@api.get("/ebooks/{ebook_id}/read")
async def read_ebook(ebook_id: str, auth: Optional[str] = Query(None), authorization: Optional[str] = None):
    # Accept token via query param or header
    token = None
    if auth:
        token = auth
    elif authorization and authorization.startswith("Bearer "):
        token = authorization.split(" ", 1)[1]
    if not token:
        raise HTTPException(status_code=401, detail="Auth required")
    payload = decode_token(token)
    user_id = payload["sub"]
    role = payload["role"]

    ebook = await db.ebooks.find_one({"id": ebook_id}, {"_id": 0})
    if not ebook:
        raise HTTPException(status_code=404, detail="Ebook not found")

    # Access: admin, seller-owner, or buyer who purchased
    allowed = role == "admin" or ebook["seller_id"] == user_id
    if not allowed:
        purchase = await db.purchases.find_one({"ebook_id": ebook_id, "buyer_id": user_id, "status": "paid"})
        if purchase:
            allowed = True
    if not allowed:
        raise HTTPException(status_code=403, detail="Purchase required")

    if not ebook.get("file_path"):
        raise HTTPException(status_code=404, detail="File not uploaded")
    data, ct = get_object(ebook["file_path"])
    return Response(content=data, media_type=ct or "application/pdf")


@api.get("/files/cover/{ebook_id}")
async def get_cover(ebook_id: str):
    ebook = await db.ebooks.find_one({"id": ebook_id}, {"_id": 0})
    if not ebook or not ebook.get("cover_url"):
        raise HTTPException(status_code=404, detail="Cover not found")
    data, ct = get_object(ebook["cover_url"])
    return Response(content=data, media_type=ct or "image/png")


# --- RAZORPAY: SUBSCRIPTION ---
@api.post("/subscribe/create-order")
async def subscribe_create(plan: str, payload: dict = Depends(get_current_user_payload)):
    if plan not in PLAN_CATALOG:
        raise HTTPException(status_code=400, detail="Invalid plan")
    role = payload["role"]
    if plan == "reseller_monthly" and role != "reseller":
        raise HTTPException(status_code=403, detail="Only resellers can buy this plan")
    if plan in ("growth", "premium", "premium_pro") and role != "seller":
        raise HTTPException(status_code=403, detail="Only sellers can buy this plan")

    cat = await get_plan(plan)
    amount_paise = int(cat["amount"] * 100)
    order = razor.order.create({
        "amount": amount_paise,
        "currency": "INR",
        "receipt": f"sub_{uuid.uuid4().hex[:12]}",
        "payment_capture": 1,
        "notes": {"user_id": payload["sub"], "plan": plan, "type": "subscription"}
    })
    sub = SubscriptionOrder(
        user_id=payload["sub"], plan=plan, amount=cat["amount"],
        razorpay_order_id=order["id"],
    )
    await db.subscription_orders.insert_one(sub.model_dump())
    return {"order_id": order["id"], "amount": amount_paise, "currency": "INR", "key_id": RAZORPAY_KEY_ID, "plan": plan, "label": cat["label"]}


def verify_razorpay_signature(order_id: str, payment_id: str, signature: str) -> bool:
    body = f"{order_id}|{payment_id}"
    expected = hmac.new(RAZORPAY_KEY_SECRET.encode(), body.encode(), hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature)


@api.post("/subscribe/verify")
async def subscribe_verify(
    order_id: str = Form(...),
    payment_id: str = Form(...),
    signature: str = Form(...),
    payload: dict = Depends(get_current_user_payload),
):
    if not verify_razorpay_signature(order_id, payment_id, signature):
        raise HTTPException(status_code=400, detail="Signature verification failed")
    sub = await db.subscription_orders.find_one({"razorpay_order_id": order_id}, {"_id": 0})
    if not sub:
        raise HTTPException(status_code=404, detail="Order not found")
    plan = sub["plan"]
    cat = await get_plan(plan)
    expiry = (datetime.now(timezone.utc) + timedelta(days=cat["duration_days"])).isoformat()
    await db.subscription_orders.update_one({"razorpay_order_id": order_id},
                                            {"$set": {"status": "paid", "razorpay_payment_id": payment_id}})
    update_fields = {
        "subscription_plan": plan,
        "subscription_active": True,
        "subscription_expires_at": expiry,
        "ebook_upload_limit": cat["limit"],
    }
    await db.users.update_one({"id": payload["sub"]}, {"$set": update_fields})
    await log_action("subscription_paid", payload["sub"], payload["email"], f"Plan: {plan}")
    return {"status": "ok", "plan": plan, "expires_at": expiry}


# --- RAZORPAY: PURCHASE EBOOK ---
@api.post("/purchase/create-order")
async def purchase_create(ebook_id: str = Form(...), reseller_id: Optional[str] = Form(None),
                          link_code: Optional[str] = Form(None),
                          payload: dict = Depends(get_current_user_payload)):
    ebook = await db.ebooks.find_one({"id": ebook_id}, {"_id": 0})
    if not ebook:
        raise HTTPException(status_code=404, detail="Ebook not found")
    existing = await db.purchases.find_one({"ebook_id": ebook_id, "buyer_id": payload["sub"], "status": "paid"})
    if existing:
        raise HTTPException(status_code=400, detail="Already purchased")
    link = None
    if link_code:
        link = await db.reseller_links.find_one({"code": link_code}, {"_id": 0})
        if link:
            reseller_id = link["reseller_id"]

    amount = link["total_price"] if link else ebook["price"]
    amount_paise = int(amount * 100)
    order = razor.order.create({
        "amount": amount_paise, "currency": "INR",
        "receipt": f"buy_{uuid.uuid4().hex[:12]}",
        "payment_capture": 1,
        "notes": {"ebook_id": ebook_id, "buyer_id": payload["sub"], "type": "purchase"}
    })

    commission = round(amount * COMMISSION, 2)
    if link:
        # 15% of gross to platform; reseller keeps their margin; seller gets base minus platform's share of base
        reseller_earning = round(link["margin"], 2)
        base_after_commission = round(ebook["price"] - (ebook["price"] * COMMISSION), 2)
        seller_earning = base_after_commission
        # recompute commission = amount - (seller + reseller) to always net 15% of gross
        commission = round(amount - seller_earning - reseller_earning, 2)
    elif reseller_id:
        reseller_earning = round(amount * 0.20, 2)
        seller_earning = round(amount - commission - reseller_earning, 2)
    else:
        reseller_earning = 0.0
        seller_earning = round(amount - commission, 2)

    p = Purchase(
        ebook_id=ebook_id, ebook_title=ebook["title"], seller_id=ebook["seller_id"],
        buyer_id=payload["sub"], buyer_role=payload["role"],
        reseller_id=reseller_id, amount=amount,
        seller_earning=seller_earning, reseller_earning=reseller_earning,
        platform_commission=commission,
        razorpay_order_id=order["id"],
    )
    await db.purchases.insert_one(p.model_dump())
    return {"order_id": order["id"], "amount": amount_paise, "currency": "INR", "key_id": RAZORPAY_KEY_ID,
            "ebook_title": ebook["title"]}


@api.post("/purchase/verify")
async def purchase_verify(
    order_id: str = Form(...), payment_id: str = Form(...), signature: str = Form(...),
    payload: dict = Depends(get_current_user_payload),
):
    if not verify_razorpay_signature(order_id, payment_id, signature):
        raise HTTPException(status_code=400, detail="Signature verification failed")
    p = await db.purchases.find_one({"razorpay_order_id": order_id}, {"_id": 0})
    if not p:
        raise HTTPException(status_code=404, detail="Order not found")
    await db.purchases.update_one({"razorpay_order_id": order_id},
                                  {"$set": {"status": "paid", "razorpay_payment_id": payment_id}})
    await db.ebooks.update_one({"id": p["ebook_id"]},
                               {"$inc": {"total_sales": 1, "total_revenue": p["amount"]}})
    if p.get("reseller_id"):
        await db.ads.update_many({"reseller_id": p["reseller_id"], "ebook_id": p["ebook_id"]},
                                 {"$inc": {"conversions": 1}})
    await log_action("purchase_paid", payload["sub"], payload["email"], f"Ebook: {p['ebook_title']} - ₹{p['amount']}")
    return {"status": "ok"}


# --- DASHBOARD STATS ---
def _window(days: int) -> str:
    return (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()


async def _sum_earning(match: dict, earning_field: str) -> float:
    cursor = db.purchases.aggregate([
        {"$match": {**match, "status": "paid"}},
        {"$group": {"_id": None, "total": {"$sum": f"${earning_field}"}}},
    ])
    async for row in cursor:
        return round(float(row["total"]), 2)
    return 0.0


@api.get("/dashboard/seller")
async def seller_dashboard(payload: dict = Depends(require_role("seller"))):
    sid = payload["sub"]
    today = _window(1)
    week = _window(7)
    total_sales = await db.purchases.count_documents({"seller_id": sid, "status": "paid"})
    lifetime = await _sum_earning({"seller_id": sid}, "seller_earning")
    today_e = await _sum_earning({"seller_id": sid, "created_at": {"$gte": today}}, "seller_earning")
    week_e = await _sum_earning({"seller_id": sid, "created_at": {"$gte": week}}, "seller_earning")
    active_ebooks = await db.ebooks.count_documents({"seller_id": sid, "is_active": True})
    user_doc = await db.users.find_one({"id": sid}, {"_id": 0})
    return {
        "total_sales": total_sales,
        "earning_today": today_e,
        "earning_7d": week_e,
        "earning_lifetime": lifetime,
        "active_ebooks": active_ebooks,
        "upload_limit": user_doc.get("ebook_upload_limit", 0),
        "subscription_plan": user_doc.get("subscription_plan"),
        "subscription_active": user_doc.get("subscription_active", False),
        "subscription_expires_at": user_doc.get("subscription_expires_at"),
    }


@api.get("/dashboard/reseller")
async def reseller_dashboard(payload: dict = Depends(require_role("reseller"))):
    rid = payload["sub"]
    today = _window(1)
    week = _window(7)
    total_reselling = await db.purchases.count_documents({"reseller_id": rid, "status": "paid"})
    lifetime = await _sum_earning({"reseller_id": rid}, "reseller_earning")
    today_e = await _sum_earning({"reseller_id": rid, "created_at": {"$gte": today}}, "reseller_earning")
    week_e = await _sum_earning({"reseller_id": rid, "created_at": {"$gte": week}}, "reseller_earning")
    user_doc = await db.users.find_one({"id": rid}, {"_id": 0})
    active_ads = await db.ads.count_documents({"reseller_id": rid, "is_active": True})
    purchased = await db.purchases.count_documents({"buyer_id": rid, "status": "paid"})
    return {
        "total_reselling": total_reselling,
        "earning_today": today_e,
        "earning_7d": week_e,
        "earning_lifetime": lifetime,
        "active_ads": active_ads,
        "purchased_count": purchased,
        "subscription_active": user_doc.get("subscription_active", False),
        "subscription_expires_at": user_doc.get("subscription_expires_at"),
    }


@api.get("/dashboard/admin")
async def admin_dashboard(payload: dict = Depends(require_role("admin"))):
    today = _window(1)
    week = _window(7)
    commission_lifetime = await _sum_earning({}, "platform_commission")
    commission_today = await _sum_earning({"created_at": {"$gte": today}}, "platform_commission")
    commission_week = await _sum_earning({"created_at": {"$gte": week}}, "platform_commission")
    total_users = await db.users.count_documents({"role": "reseller"})
    total_sellers = await db.users.count_documents({"role": "seller"})
    total_ebooks = await db.ebooks.count_documents({})
    total_purchases = await db.purchases.count_documents({"status": "paid"})
    active_ads = await db.ads.count_documents({"is_active": True})
    active_subs = await db.users.count_documents({"subscription_active": True})
    return {
        "commission_lifetime": commission_lifetime,
        "commission_today": commission_today,
        "commission_7d": commission_week,
        "total_users": total_users,
        "total_sellers": total_sellers,
        "total_ebooks": total_ebooks,
        "total_purchases": total_purchases,
        "active_ads": active_ads,
        "active_subscriptions": active_subs,
    }


# --- LEADERBOARDS ---
@api.get("/leaderboard/sellers")
async def leaderboard_sellers():
    pipeline = [
        {"$match": {"status": "paid"}},
        {"$group": {"_id": "$seller_id", "total_sales": {"$sum": 1}, "revenue": {"$sum": "$seller_earning"}}},
        {"$sort": {"revenue": -1}},
        {"$limit": 20},
    ]
    rows = []
    async for row in db.purchases.aggregate(pipeline):
        u = await db.users.find_one({"id": row["_id"]}, {"_id": 0})
        rows.append({"user_id": row["_id"], "name": u["name"] if u else "Unknown",
                     "total_sales": row["total_sales"], "revenue": round(float(row["revenue"]), 2)})
    return rows


@api.get("/leaderboard/resellers")
async def leaderboard_resellers():
    pipeline = [
        {"$match": {"status": "paid", "reseller_id": {"$ne": None}}},
        {"$group": {"_id": "$reseller_id", "total_reselling": {"$sum": 1}, "revenue": {"$sum": "$reseller_earning"}}},
        {"$sort": {"revenue": -1}},
        {"$limit": 20},
    ]
    rows = []
    async for row in db.purchases.aggregate(pipeline):
        u = await db.users.find_one({"id": row["_id"]}, {"_id": 0})
        rows.append({"user_id": row["_id"], "name": u["name"] if u else "Unknown",
                     "total_reselling": row["total_reselling"], "revenue": round(float(row["revenue"]), 2)})
    return rows


# --- ADS ---
@api.get("/ads")
async def list_ads():
    ads = await db.ads.find({"is_active": True}, {"_id": 0}).sort("created_at", -1).to_list(200)
    return ads


@api.post("/ads")
async def create_ad(payload_body: AdCreate, payload: dict = Depends(require_role("reseller"))):
    user_doc = await db.users.find_one({"id": payload["sub"]}, {"_id": 0})
    if not user_doc.get("subscription_active"):
        raise HTTPException(status_code=402, detail="Reseller subscription required")
    # Must have purchased
    bought = await db.purchases.find_one({"ebook_id": payload_body.ebook_id, "buyer_id": payload["sub"], "status": "paid"})
    if not bought:
        raise HTTPException(status_code=403, detail="You must purchase this e-book before reselling")
    ebook = await db.ebooks.find_one({"id": payload_body.ebook_id}, {"_id": 0})
    if not ebook:
        raise HTTPException(status_code=404, detail="Ebook not found")
    a = Ad(reseller_id=payload["sub"], reseller_name=user_doc["name"],
           ebook_id=payload_body.ebook_id, ebook_title=ebook["title"], tagline=payload_body.tagline)
    await db.ads.insert_one(a.model_dump())
    return a.model_dump()


@api.get("/ads/mine")
async def my_ads(payload: dict = Depends(require_role("reseller"))):
    return await db.ads.find({"reseller_id": payload["sub"]}, {"_id": 0}).to_list(200)


@api.post("/ads/{ad_id}/click")
async def click_ad(ad_id: str):
    await db.ads.update_one({"id": ad_id}, {"$inc": {"clicks": 1}})
    return {"ok": True}


# --- MY DATA ---
@api.get("/my/ebooks")
async def my_ebooks(payload: dict = Depends(require_role("seller"))):
    return await db.ebooks.find({"seller_id": payload["sub"]}, {"_id": 0}).sort("created_at", -1).to_list(500)


@api.get("/my/purchases")
async def my_purchases(payload: dict = Depends(get_current_user_payload)):
    return await db.purchases.find({"buyer_id": payload["sub"], "status": "paid"}, {"_id": 0}).sort("created_at", -1).to_list(500)


# --- ADMIN ---
@api.get("/admin/users")
async def admin_list_users(payload: dict = Depends(require_role("admin"))):
    users = await db.users.find({}, {"_id": 0, "password_hash": 0}).to_list(1000)
    return users


@api.get("/admin/ebooks")
async def admin_list_ebooks(payload: dict = Depends(require_role("admin"))):
    return await db.ebooks.find({}, {"_id": 0}).sort("created_at", -1).to_list(1000)


@api.delete("/admin/ebooks/{ebook_id}")
async def admin_delete_ebook(ebook_id: str, payload: dict = Depends(require_role("admin"))):
    await db.ebooks.update_one({"id": ebook_id}, {"$set": {"is_active": False}})
    await log_action("admin_ebook_removed", payload["sub"], payload["email"], f"Ebook: {ebook_id}")
    return {"ok": True}


@api.delete("/admin/users/{user_id}")
async def admin_delete_user(user_id: str, payload: dict = Depends(require_role("admin"))):
    doc = await db.users.find_one({"id": user_id})
    if doc and doc.get("role") == "admin":
        raise HTTPException(status_code=400, detail="Cannot remove admin")
    await db.users.delete_one({"id": user_id})
    await log_action("admin_user_removed", payload["sub"], payload["email"], f"User: {user_id}")
    return {"ok": True}


@api.get("/admin/purchases")
async def admin_purchases(payload: dict = Depends(require_role("admin"))):
    return await db.purchases.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)


@api.get("/admin/subscriptions")
async def admin_subs(payload: dict = Depends(require_role("admin"))):
    return await db.subscription_orders.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)


@api.get("/admin/ads")
async def admin_ads(payload: dict = Depends(require_role("admin"))):
    return await db.ads.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)


@api.get("/admin/logs")
async def admin_logs(payload: dict = Depends(require_role("admin"))):
    return await db.logs.find({}, {"_id": 0}).sort("created_at", -1).to_list(300)


# --- CHAT (past messages) ---
@api.get("/chat/{ebook_id}")
async def chat_history(ebook_id: str):
    msgs = await db.chat_messages.find({"ebook_id": ebook_id}, {"_id": 0}).sort("created_at", -1).limit(50).to_list(50)
    msgs.reverse()
    return msgs


# --- WEBSOCKET ---
@app.websocket("/ws/read/{ebook_id}")
async def ws_reader(websocket: WebSocket, ebook_id: str, token: str = Query(...)):
    try:
        payload = decode_token(token)
    except HTTPException:
        await websocket.close(code=4401)
        return
    user_id = payload["sub"]
    user_name = payload["email"].split("@")[0]
    doc = await db.users.find_one({"id": user_id}, {"_id": 0})
    if doc:
        user_name = doc["name"]

    await manager.connect(ebook_id, websocket, user_id, user_name)
    try:
        while True:
            raw = await websocket.receive_text()
            import json as _json
            try:
                msg = _json.loads(raw)
            except Exception:
                continue
            if msg.get("type") == "chat":
                text = str(msg.get("text", "")).strip()[:500]
                if not text:
                    continue
                cm = ChatMessage(ebook_id=ebook_id, user_id=user_id, user_name=user_name, text=text)
                await db.chat_messages.insert_one(cm.model_dump())
                await manager.broadcast(ebook_id, {"type": "chat", **cm.model_dump()})
            elif msg.get("type") == "typing":
                await manager.broadcast(ebook_id, {"type": "typing", "user_id": user_id, "user_name": user_name})
            elif msg.get("type") == "ping":
                await manager.broadcast_count(ebook_id)
    except WebSocketDisconnect:
        manager.disconnect(websocket)
        await manager.broadcast_count(ebook_id)
    except Exception as e:
        logger.exception(f"ws error: {e}")
        manager.disconnect(websocket)
        await manager.broadcast_count(ebook_id)


# --- PROFILE / BANK / WITHDRAW ---
@api.post("/profile/avatar")
async def upload_avatar(file: UploadFile = File(...), payload: dict = Depends(get_current_user_payload)):
    ext = (file.filename.rsplit(".", 1)[-1] if file.filename and "." in file.filename else "png").lower()
    if ext not in ("png", "jpg", "jpeg", "webp"):
        raise HTTPException(status_code=400, detail="Invalid image type")
    data = await file.read()
    if len(data) > 5 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Avatar exceeds 5MB")
    p = f"{APP_NAME}/avatars/{payload['sub']}/{uuid.uuid4()}.{ext}"
    try:
        res = put_object(p, data, file.content_type or "image/png")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Upload failed: {str(e)[:200]}")
    await db.users.update_one({"id": payload["sub"]}, {"$set": {"avatar_path": res["path"]}})
    return {"avatar_path": res["path"]}


@api.get("/files/avatar/{user_id}")
async def get_avatar(user_id: str):
    u = await db.users.find_one({"id": user_id}, {"_id": 0})
    if not u or not u.get("avatar_path"):
        raise HTTPException(status_code=404, detail="No avatar")
    data, ct = get_object(u["avatar_path"])
    return Response(content=data, media_type=ct or "image/png")


class ProfileUpdate(BaseModel):
    name: Optional[str] = None
    bio: Optional[str] = None
    account_holder: Optional[str] = None
    account_number: Optional[str] = None
    bank_name: Optional[str] = None
    ifsc: Optional[str] = None
    upi_id: Optional[str] = None
    otp_code: Optional[str] = None


@api.put("/profile")
async def update_profile(payload_body: ProfileUpdate, payload: dict = Depends(get_current_user_payload)):
    updates = {}
    if payload_body.name is not None: updates["name"] = payload_body.name
    if payload_body.bio is not None: updates["bio"] = payload_body.bio
    bank_fields = {k: getattr(payload_body, k) for k in ("account_holder", "account_number", "bank_name", "ifsc", "upi_id")
                   if getattr(payload_body, k) is not None}
    if bank_fields:
        # OTP required to update bank
        if not payload_body.otp_code:
            raise HTTPException(status_code=400, detail="OTP required to save bank/UPI details")
        ok = await verify_otp(db, payload["email"], "bank", payload_body.otp_code)
        if not ok:
            raise HTTPException(status_code=400, detail="Invalid or expired OTP")
        u = await db.users.find_one({"id": payload["sub"]}, {"_id": 0})
        current = u.get("bank") or {}
        current.update(bank_fields)
        updates["bank"] = current
    if updates:
        await db.users.update_one({"id": payload["sub"]}, {"$set": updates})
    u = await db.users.find_one({"id": payload["sub"]}, {"_id": 0})
    return user_to_public(u).model_dump()


@api.post("/profile/bank/request-otp")
async def bank_request_otp(payload: dict = Depends(get_current_user_payload)):
    await create_and_send_otp(db, payload["email"], "bank")
    return {"ok": True, "message": "OTP sent to your email"}


@api.post("/withdraw")
async def create_withdraw(amount: float = Form(...), payload: dict = Depends(get_current_user_payload)):
    if payload["role"] not in ("seller", "reseller"):
        raise HTTPException(status_code=403, detail="Only sellers/resellers can withdraw")
    if amount <= 0:
        raise HTTPException(status_code=400, detail="Invalid amount")
    u = await db.users.find_one({"id": payload["sub"]}, {"_id": 0})
    bank = u.get("bank") or {}
    if not (bank.get("account_number") and bank.get("ifsc")):
        raise HTTPException(status_code=400, detail="Please save your bank details first")
    # Compute available balance
    field = "seller_earning" if payload["role"] == "seller" else "reseller_earning"
    match = {"seller_id": payload["sub"]} if payload["role"] == "seller" else {"reseller_id": payload["sub"]}
    earned = await _sum_earning(match, field)
    # subtract past withdraw requests (pending/approved/paid)
    used = 0.0
    async for w in db.withdrawals.find({"user_id": payload["sub"], "status": {"$in": ["pending", "approved", "paid"]}}, {"_id": 0}):
        used += float(w["amount"])
    if amount > (earned - used):
        raise HTTPException(status_code=400, detail=f"Requested amount exceeds available balance ₹{round(earned - used, 2)}")
    w = WithdrawRequest(
        user_id=payload["sub"], user_email=payload["email"], user_role=payload["role"],
        amount=amount, bank_snapshot=bank,
    )
    await db.withdrawals.insert_one(w.model_dump())
    await log_action("withdraw_requested", payload["sub"], payload["email"], f"₹{amount}")
    return w.model_dump()


@api.get("/withdraw/mine")
async def my_withdrawals(payload: dict = Depends(get_current_user_payload)):
    return await db.withdrawals.find({"user_id": payload["sub"]}, {"_id": 0}).sort("created_at", -1).to_list(200)


@api.get("/admin/withdrawals")
async def admin_withdrawals(payload: dict = Depends(require_role("admin"))):
    return await db.withdrawals.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)


@api.post("/admin/withdrawals/{wid}")
async def admin_update_withdraw(wid: str, status: str = Form(...), admin_note: str = Form(""),
                                payload: dict = Depends(require_role("admin"))):
    if status not in ("approved", "rejected", "paid", "pending"):
        raise HTTPException(status_code=400, detail="Invalid status")
    await db.withdrawals.update_one({"id": wid}, {"$set": {"status": status, "admin_note": admin_note}})
    await log_action("withdraw_updated", payload["sub"], payload["email"], f"{wid}: {status}")
    return {"ok": True}


# --- EBOOK EDIT/DELETE ---
class EbookUpdate(BaseModel):
    title: Optional[str] = None
    author: Optional[str] = None
    description: Optional[str] = None
    price: Optional[float] = None
    category: Optional[str] = None


@api.put("/ebooks/{ebook_id}")
async def update_ebook(ebook_id: str, body: EbookUpdate, payload: dict = Depends(require_role("seller", "admin"))):
    ebook = await db.ebooks.find_one({"id": ebook_id}, {"_id": 0})
    if not ebook:
        raise HTTPException(status_code=404, detail="Not found")
    if payload["role"] != "admin" and ebook["seller_id"] != payload["sub"]:
        raise HTTPException(status_code=403, detail="Not owner")
    updates = {k: v for k, v in body.model_dump().items() if v is not None}
    if updates:
        await db.ebooks.update_one({"id": ebook_id}, {"$set": updates})
    await log_action("ebook_updated", payload["sub"], payload["email"], ebook_id)
    return {"ok": True}


@api.delete("/ebooks/{ebook_id}")
async def delete_ebook(ebook_id: str, payload: dict = Depends(require_role("seller", "admin"))):
    ebook = await db.ebooks.find_one({"id": ebook_id}, {"_id": 0})
    if not ebook:
        raise HTTPException(status_code=404, detail="Not found")
    if payload["role"] != "admin" and ebook["seller_id"] != payload["sub"]:
        raise HTTPException(status_code=403, detail="Not owner")
    await db.ebooks.update_one({"id": ebook_id}, {"$set": {"is_active": False}})
    await log_action("ebook_deleted", payload["sub"], payload["email"], ebook_id)
    return {"ok": True}


# --- AUTHOR PROFILE PAGE ---
@api.get("/authors/{user_id}")
async def author_page(user_id: str):
    u = await db.users.find_one({"id": user_id, "role": "seller"}, {"_id": 0, "password_hash": 0, "bank": 0})
    if not u:
        raise HTTPException(status_code=404, detail="Author not found")
    ebooks = await db.ebooks.find({"seller_id": user_id, "is_active": True}, {"_id": 0}).sort("created_at", -1).to_list(200)
    total_sales = sum(e.get("total_sales", 0) for e in ebooks)
    return {"author": {"id": u["id"], "name": u["name"], "bio": u.get("bio", ""), "avatar_path": u.get("avatar_path")},
            "ebooks": ebooks, "total_sales": total_sales, "total_books": len(ebooks)}


# --- ADMIN PLAN CONFIG ---
class PlanUpdate(BaseModel):
    amount: Optional[float] = None
    limit: Optional[int] = None
    duration_days: Optional[int] = None
    label: Optional[str] = None


@api.put("/admin/plans/{plan_key}")
async def admin_update_plan(plan_key: str, body: PlanUpdate, payload: dict = Depends(require_role("admin"))):
    if plan_key not in PLAN_CATALOG:
        raise HTTPException(status_code=404, detail="Unknown plan")
    updates = {k: v for k, v in body.model_dump().items() if v is not None}
    if updates:
        await db.plans.update_one({"key": plan_key}, {"$set": updates}, upsert=True)
    await log_action("plan_updated", payload["sub"], payload["email"], f"{plan_key}: {updates}")
    doc = await db.plans.find_one({"key": plan_key}, {"_id": 0})
    return doc


# --- Plans info ---
import secrets


class ResellerLinkCreate(BaseModel):
    ebook_id: str
    margin: float


@api.post("/reseller/links")
async def create_reseller_link(body: ResellerLinkCreate, payload: dict = Depends(require_role("reseller"))):
    u = await db.users.find_one({"id": payload["sub"]}, {"_id": 0})
    if not u.get("subscription_active"):
        raise HTTPException(status_code=402, detail="Reseller subscription required (₹19/mo)")
    ebook = await db.ebooks.find_one({"id": body.ebook_id, "is_active": True}, {"_id": 0})
    if not ebook:
        raise HTTPException(status_code=404, detail="E-book not found")
    if body.margin < 0:
        raise HTTPException(status_code=400, detail="Margin must be >= 0")
    code = secrets.token_urlsafe(6).replace("-", "").replace("_", "")[:8]
    doc = {"id": str(uuid.uuid4()), "code": code, "reseller_id": payload["sub"], "reseller_name": u["name"],
           "ebook_id": body.ebook_id, "ebook_title": ebook["title"], "base_price": ebook["price"],
           "margin": body.margin, "total_price": ebook["price"] + body.margin,
           "clicks": 0, "conversions": 0, "created_at": datetime.now(timezone.utc).isoformat()}
    await db.reseller_links.insert_one(doc)
    return {**doc, "checkout_url": f"/checkout/{code}"}


@api.get("/reseller/links/mine")
async def my_links(payload: dict = Depends(require_role("reseller"))):
    return await db.reseller_links.find({"reseller_id": payload["sub"]}, {"_id": 0}).sort("created_at", -1).to_list(200)


@api.get("/checkout/{code}")
async def checkout_info(code: str):
    link = await db.reseller_links.find_one({"code": code}, {"_id": 0})
    if not link:
        raise HTTPException(status_code=404, detail="Invalid link")
    await db.reseller_links.update_one({"code": code}, {"$inc": {"clicks": 1}})
    ebook = await db.ebooks.find_one({"id": link["ebook_id"]}, {"_id": 0}) or {}
    return {"ebook_id": link["ebook_id"], "ebook_title": link["ebook_title"], "author": ebook.get("author", ""),
            "description": ebook.get("description", ""), "total_price": link["total_price"],
            "reseller_id": link["reseller_id"], "code": code}


# --- EVENTS ---
class EventCreate(BaseModel):
    title: str
    banner_url: str = ""
    click_url: str = ""
    start_at: str
    end_at: str
    active: bool = True


@api.post("/admin/events")
async def create_event(body: EventCreate, payload: dict = Depends(require_role("admin"))):
    doc = {"id": str(uuid.uuid4()), **body.model_dump(), "created_at": datetime.now(timezone.utc).isoformat()}
    await db.events.insert_one(doc)
    return {k: v for k, v in doc.items() if k != "_id"}


@api.get("/admin/events")
async def list_events_admin(payload: dict = Depends(require_role("admin"))):
    return await db.events.find({}, {"_id": 0}).sort("created_at", -1).to_list(100)


@api.delete("/admin/events/{eid}")
async def delete_event(eid: str, payload: dict = Depends(require_role("admin"))):
    await db.events.delete_one({"id": eid})
    return {"ok": True}


@api.get("/events/active")
async def active_events():
    now = datetime.now(timezone.utc).isoformat()
    return await db.events.find({"active": True, "start_at": {"$lte": now}, "end_at": {"$gte": now}}, {"_id": 0}).to_list(20)


@api.get("/plans")
async def get_plans():
    plans = await db.plans.find({}, {"_id": 0}).to_list(20)
    if not plans:
        return PLAN_CATALOG
    return {p["key"]: p for p in plans}


@api.get("/")
async def root():
    return {"message": "LibroEarn API", "version": "1.0"}


app.include_router(api)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)
