"""Pydantic models for LibroEarn."""
from datetime import datetime, timezone
from typing import Optional, List, Literal
from pydantic import BaseModel, Field, EmailStr, ConfigDict
import uuid


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _uid() -> str:
    return str(uuid.uuid4())


Role = Literal["admin", "seller", "reseller"]


class BankAccount(BaseModel):
    account_holder: str = ""
    account_number: str = ""
    bank_name: str = ""
    ifsc: str = ""
    upi_id: str = ""


class User(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=_uid)
    email: EmailStr
    name: str
    password_hash: str
    role: Role = "reseller"
    # Profile
    avatar_path: Optional[str] = None
    bio: str = ""
    bank: BankAccount = Field(default_factory=BankAccount)
    accepted_terms_at: Optional[str] = None
    # Subscription state
    subscription_plan: Optional[str] = None
    subscription_active: bool = False
    subscription_expires_at: Optional[str] = None
    ebook_upload_limit: int = 0
    created_at: str = Field(default_factory=_now_iso)


class WithdrawRequest(BaseModel):
    id: str = Field(default_factory=_uid)
    user_id: str
    user_email: str
    user_role: str
    amount: float
    bank_snapshot: dict = Field(default_factory=dict)
    status: str = "pending"  # pending | approved | rejected | paid
    admin_note: str = ""
    created_at: str = Field(default_factory=_now_iso)


class SignupPayload(BaseModel):
    email: EmailStr
    name: str
    password: str
    role: Role = "reseller"
    accepted_terms: bool = False
    otp_code: Optional[str] = None


class LoginPayload(BaseModel):
    email: EmailStr
    password: str


class UserPublic(BaseModel):
    id: str
    email: str
    name: str
    role: str
    avatar_path: Optional[str] = None
    bio: Optional[str] = ""
    bank: Optional[dict] = None
    accepted_terms_at: Optional[str] = None
    subscription_plan: Optional[str] = None
    subscription_active: bool = False
    subscription_expires_at: Optional[str] = None
    ebook_upload_limit: int = 0
    created_at: str


class Ebook(BaseModel):
    id: str = Field(default_factory=_uid)
    seller_id: str
    seller_name: str
    title: str
    author: str
    description: str
    price: float  # INR
    cover_url: Optional[str] = None  # storage path
    file_path: Optional[str] = None  # storage path to PDF/EPUB
    category: str = "General"
    total_sales: int = 0
    total_revenue: float = 0.0
    is_active: bool = True
    created_at: str = Field(default_factory=_now_iso)


class EbookCreate(BaseModel):
    title: str
    author: str
    description: str
    price: float
    category: str = "General"


class Purchase(BaseModel):
    id: str = Field(default_factory=_uid)
    ebook_id: str
    ebook_title: str
    seller_id: str
    buyer_id: str
    buyer_role: str  # "seller"/"reseller"/"admin"/"guest"
    reseller_id: Optional[str] = None  # if bought via reseller ad
    amount: float
    seller_earning: float
    reseller_earning: float = 0.0
    platform_commission: float
    razorpay_order_id: Optional[str] = None
    razorpay_payment_id: Optional[str] = None
    status: str = "created"  # created | paid | failed
    created_at: str = Field(default_factory=_now_iso)


class SubscriptionOrder(BaseModel):
    id: str = Field(default_factory=_uid)
    user_id: str
    plan: str  # growth/premium/premium_pro/reseller_monthly
    amount: float
    razorpay_order_id: str
    razorpay_payment_id: Optional[str] = None
    status: str = "created"
    created_at: str = Field(default_factory=_now_iso)


class Ad(BaseModel):
    id: str = Field(default_factory=_uid)
    reseller_id: str
    reseller_name: str
    ebook_id: str
    ebook_title: str
    tagline: str
    is_active: bool = True
    clicks: int = 0
    conversions: int = 0
    created_at: str = Field(default_factory=_now_iso)


class AdCreate(BaseModel):
    ebook_id: str
    tagline: str


class ChatMessage(BaseModel):
    id: str = Field(default_factory=_uid)
    ebook_id: str
    user_id: str
    user_name: str
    text: str
    created_at: str = Field(default_factory=_now_iso)


class LogEntry(BaseModel):
    id: str = Field(default_factory=_uid)
    action: str
    actor_id: Optional[str] = None
    actor_email: Optional[str] = None
    detail: str = ""
    created_at: str = Field(default_factory=_now_iso)


PLAN_CATALOG = {
    "growth": {"amount": 199, "limit": 10, "duration_days": 365, "label": "Growth"},
    "premium": {"amount": 349, "limit": 50, "duration_days": 365, "label": "Premium"},
    "premium_pro": {"amount": 1499, "limit": 9999, "duration_days": 365, "label": "Premium Pro"},
    "reseller_monthly": {"amount": 19, "limit": 0, "duration_days": 30, "label": "Reseller Monthly"},
}
