"""OTP + email helpers using Resend."""
import os, random, logging, requests
from datetime import datetime, timezone, timedelta

logger = logging.getLogger(__name__)
RESEND_API_KEY = os.environ.get("RESEND_API_KEY", "")
EMAIL_FROM = os.environ.get("EMAIL_FROM", "LibroEarn <onboarding@resend.dev>")


def generate_otp() -> str:
    return f"{random.randint(0, 999999):06d}"


def send_email(to: str, subject: str, html: str) -> bool:
    if not RESEND_API_KEY:
        logger.warning(f"[EMAIL-DEV] to={to} subject={subject} body={html[:200]}")
        return True
    try:
        r = requests.post("https://api.resend.com/emails",
                          headers={"Authorization": f"Bearer {RESEND_API_KEY}", "Content-Type": "application/json"},
                          json={"from": EMAIL_FROM, "to": [to], "subject": subject, "html": html}, timeout=15)
        if r.status_code >= 400:
            logger.error(f"Resend error {r.status_code}: {r.text}")
            return False
        return True
    except Exception as e:
        logger.exception(f"Resend send failed: {e}")
        return False


async def create_and_send_otp(db, email: str, purpose: str) -> bool:
    code = generate_otp()
    expires = (datetime.now(timezone.utc) + timedelta(minutes=10)).isoformat()
    await db.otps.delete_many({"email": email, "purpose": purpose})
    await db.otps.insert_one({"email": email, "purpose": purpose, "code": code, "expires_at": expires,
                              "attempts": 0, "created_at": datetime.now(timezone.utc).isoformat()})
    label = {"signup": "verify your LibroEarn account", "bank": "authorise bank details update"}.get(purpose, purpose)
    html = f"""<div style='font-family:sans-serif;padding:20px'>
        <h2 style='color:#C05A46'>Your LibroEarn code</h2>
        <p>Use the code below to {label}. It expires in 10 minutes.</p>
        <div style='font-size:32px;letter-spacing:8px;font-weight:600;color:#1A1F16;background:#F0EBE1;padding:16px;text-align:center'>{code}</div>
        <p style='color:#4A5546;font-size:12px'>If you didn't request this, ignore this email.</p></div>"""
    return send_email(email, f"LibroEarn OTP: {code}", html)


async def verify_otp(db, email: str, purpose: str, code: str) -> bool:
    doc = await db.otps.find_one({"email": email, "purpose": purpose})
    if not doc:
        return False
    if doc.get("attempts", 0) >= 5:
        return False
    await db.otps.update_one({"_id": doc["_id"]}, {"$inc": {"attempts": 1}})
    if doc["code"] != code:
        return False
    if doc["expires_at"] < datetime.now(timezone.utc).isoformat():
        return False
    await db.otps.delete_one({"_id": doc["_id"]})
    return True
