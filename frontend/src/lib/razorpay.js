import api from "./api";
import { toast } from "sonner";

export function loadRazorpayScript() {
  return new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

export async function payForSubscription(plan, user, onSuccess) {
  const ok = await loadRazorpayScript();
  if (!ok) { toast.error("Razorpay failed to load"); return; }
  try {
    const { data } = await api.post(`/subscribe/create-order?plan=${plan}`);
    const rz = new window.Razorpay({
      key: data.key_id,
      amount: data.amount,
      currency: data.currency,
      order_id: data.order_id,
      name: "LibroEarn",
      description: `${data.label} Subscription`,
      prefill: { name: user?.name, email: user?.email },
      theme: { color: "#C05A46" },
      handler: async (r) => {
        const form = new FormData();
        form.append("order_id", r.razorpay_order_id);
        form.append("payment_id", r.razorpay_payment_id);
        form.append("signature", r.razorpay_signature);
        try {
          await api.post("/subscribe/verify", form);
          toast.success("Subscription active");
          onSuccess?.();
        } catch (e) {
          toast.error(e.response?.data?.detail || "Verification failed");
        }
      },
      modal: { ondismiss: () => toast("Payment cancelled") },
    });
    rz.open();
  } catch (e) {
    toast.error(e.response?.data?.detail || "Could not create order");
  }
}

export async function payForEbook(ebook, resellerId, user, onSuccess) {
  const ok = await loadRazorpayScript();
  if (!ok) { toast.error("Razorpay failed to load"); return; }
  try {
    const form = new FormData();
    form.append("ebook_id", ebook.id);
    if (resellerId) form.append("reseller_id", resellerId);
    const { data } = await api.post("/purchase/create-order", form);
    const rz = new window.Razorpay({
      key: data.key_id,
      amount: data.amount,
      currency: data.currency,
      order_id: data.order_id,
      name: "LibroEarn",
      description: `Purchase: ${data.ebook_title}`,
      prefill: { name: user?.name, email: user?.email },
      theme: { color: "#C05A46" },
      handler: async (r) => {
        const vf = new FormData();
        vf.append("order_id", r.razorpay_order_id);
        vf.append("payment_id", r.razorpay_payment_id);
        vf.append("signature", r.razorpay_signature);
        try {
          await api.post("/purchase/verify", vf);
          toast.success("Purchase complete");
          onSuccess?.();
        } catch (e) {
          toast.error(e.response?.data?.detail || "Verification failed");
        }
      },
      modal: { ondismiss: () => toast("Payment cancelled") },
    });
    rz.open();
  } catch (e) {
    toast.error(e.response?.data?.detail || "Could not create order");
  }
}
