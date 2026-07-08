# LibroEarn — PRD

## Original Problem Statement
Full-stack platform "LibroEarn" with 3 panels (Admin, Seller/Author, Reseller/User). Razorpay for subscriptions + purchases with 15% platform commission. Seller plans (Growth ₹199/10, Premium ₹349/50, Premium Pro ₹1499/unlimited yearly). Reseller ₹19/month plan. Real-time WebSocket live-reader count + text-only chat inside the e-book reader. Full admin controls.

## Architecture
- Backend: FastAPI + MongoDB (motor) + JWT auth + Razorpay + Emergent Object Storage + WebSockets
- Frontend: React 19 + React Router 7 + Sonner toasts + Tailwind + shadcn UI + Framer Motion
- Themes per panel:
  - Seller: Cyprus Green (#0E2F2F) + Sand (#F4EBE1 / #E7DCC4)
  - Reseller: Skintone (#D4A396) + Bridal Blush (#F3E1DC / #F1D4CE)
  - Admin: Tiffany Blue (#0ABAB5) + Dark Grey (#22252A)
  - Public: Organic & Earthy (Cormorant Garamond + Work Sans)

## Implemented (iterations 1 & 2)
- JWT-based auth with role selection (admin/seller/reseller); admin auto-seeded
- Mandatory Terms & Privacy acceptance modal on signup
- Razorpay integration (subscribe + purchase with signature verification)
- Dynamic plan config editable by admin via /api/admin/plans/{key}
- Emergent object storage for e-book covers, PDF/EPUB files, and avatars (with retry+reinit on 403)
- Ebook upload with subscription+limit hard cap and clear "please upgrade" alert
- Seller/Reseller/Admin dashboards with metrics (today, 7d, lifetime)
- Reseller referral ads with click/conversion tracking
- Public marketplace + featured strip on homepage
- E-book detail page + PDF reader with WebSocket live-reader count and text-only chat
- Author profile pages, share-link generation, seller edit/delete of own e-books
- Profile settings: avatar upload, bio, bank account (holder, number, bank name, IFSC)
- Withdraw funds request system with admin approve/reject/paid workflow
- Admin panel: users, ebooks, purchases, subscriptions, ads, withdrawals, plan config, activity logs

## Backlog / Next Actions
- P1: WebSocket connection resilience (auto-reconnect + typing indicators)
- P1: Featured spotlight ads slot on admin-controlled homepage carousel
- P2: Email notifications for withdrawal status changes
- P2: Author verification badge / KYC workflow
- P2: 2-factor auth for admin
