// Click-to-chat helpers. Mirrors backend/src/services/whatsapp.js.

export const toInternational = (mobile, countryCode = '91') => {
  const digits = String(mobile || '').replace(/\D/g, '');
  return digits.length === 10 ? `${countryCode}${digits}` : digits;
};

export const waLink = (mobile, countryCode, text = '') => `https://wa.me/${toInternational(mobile, countryCode)}${text ? `?text=${encodeURIComponent(text)}` : ''}`;

const fmt = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

export const renderOffer = (template, { name, shop, validTill }) =>
  String(template || '')
    .replace(/\{name\}/gi, String(name || '').trim().split(/\s+/)[0] || 'there')
    .replace(/\{shop\}/gi, shop || '')
    .replace(/\{valid_till\}/gi, fmt(validTill));

export const OFFER_TEMPLATES = [
  {
    label: 'Festive sale',
    title: 'Festive Sale',
    message: 'Hi {name}! 🎉 Our Festive Sale is live at {shop}: flat 20% off on kurtas, sarees and party wear. Valid till {valid_till}. Show this message at the counter. See you soon!',
  },
  {
    label: 'New arrivals',
    title: 'New Arrivals',
    message: 'Hi {name}! ✨ Fresh new arrivals just landed at {shop}: new season shirts, jeans and ethnic wear. Visit us this week and get 10% off your first pick. Offer valid till {valid_till}.',
  },
  {
    label: 'We miss you',
    title: 'We Miss You',
    message: "Hi {name}, it's been a while! 💛 Come back to {shop} and enjoy an extra 15% off your next bill, valid till {valid_till}. We'd love to see you again.",
  },
  {
    label: 'Loyalty reward',
    title: 'Loyalty Reward',
    message: 'Hi {name}! 🙏 Thank you for being a loyal customer of {shop}. As a thank-you, enjoy ₹300 off on bills above ₹2,000 till {valid_till}.',
  },
  {
    label: 'Clearance',
    title: 'Clearance Sale',
    message: 'Hi {name}! 🔥 Clearance Sale at {shop}: up to 50% off on selected styles while stocks last. Hurry, valid till {valid_till}!',
  },
];

export const AUDIENCE_LABELS = {
  all: 'All opted-in customers',
  top: 'Top spenders',
  inactive: "Customers who haven't visited recently",
  loyal: 'Customers with loyalty points',
};
