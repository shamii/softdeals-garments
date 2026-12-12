import api from '../api/client';

let scriptPromise;
function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://checkout.razorpay.com/v1/checkout.js';
      s.onload = resolve;
      s.onerror = () => {
        scriptPromise = undefined;
        reject(new Error('Could not load Razorpay. Check your internet connection.'));
      };
      document.body.appendChild(s);
    });
  }
  return scriptPromise;
}

/**
 * Pay for a plan and activate it. Resolves with the updated shop summary;
 * rejects with { cancelled: true } when the customer closes the checkout.
 * In test mode (no Razorpay keys on the server) the order is confirmed
 * straight away without charging.
 */
export async function payForPlan(planId) {
  const order = (await api.post('/billing/order', { plan: planId })).data.data;

  if (order.mode === 'test') {
    const res = await api.post('/billing/verify', { orderId: order.orderId });
    return { shop: res.data.data, message: res.data.message, test: true };
  }

  await loadRazorpay();
  return new Promise((resolve, reject) => {
    const rzp = new window.Razorpay({
      key: order.keyId,
      order_id: order.orderId,
      amount: order.amount,
      currency: order.currency,
      name: 'Soft Deals',
      description: `${order.plan.name} plan · ${order.shopName}`,
      prefill: order.prefill,
      notes: { plan: order.plan.id },
      theme: { color: '#2563eb' },
      handler: async (resp) => {
        try {
          const res = await api.post('/billing/verify', { orderId: resp.razorpay_order_id, paymentId: resp.razorpay_payment_id, signature: resp.razorpay_signature });
          resolve({ shop: res.data.data, message: res.data.message });
        } catch (err) {
          reject(err);
        }
      },
      modal: { ondismiss: () => reject(Object.assign(new Error('Payment cancelled'), { cancelled: true })) },
    });
    rzp.on('payment.failed', (r) => reject(new Error(r?.error?.description || 'Payment failed')));
    rzp.open();
  });
}
