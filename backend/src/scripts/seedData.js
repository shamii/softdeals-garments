const User = require('../models/User');
const Product = require('../models/Product');
const Customer = require('../models/Customer');
const Sale = require('../models/Sale');
const StockMovement = require('../models/StockMovement');
const Setting = require('../models/Setting');
const { createProduct } = require('../services/productService');
const { createSale } = require('../services/saleService');

const DEMO_PRODUCTS = [
  ['Basic Cotton T-Shirt', 'T-Shirts', 'UrbanThread', 'M', 'White', 180, 399, 0, 42],
  ['Basic Cotton T-Shirt', 'T-Shirts', 'UrbanThread', 'L', 'Black', 180, 399, 0, 35],
  ['Graphic Print Tee', 'T-Shirts', 'StreetLine', 'XL', 'Navy', 220, 549, 10, 3],
  ['Denim Slim Fit Jeans', 'Jeans', 'BlueRidge', 'M', 'Indigo', 650, 1499, 0, 28],
  ['Relaxed Fit Jeans', 'Jeans', 'BlueRidge', 'L', 'Light Blue', 700, 1599, 5, 18],
  ['Classic Pullover Hoodie', 'Hoodies', 'Northwind', 'L', 'Grey', 800, 1799, 0, 4],
  ['Zip-Up Hoodie', 'Hoodies', 'Northwind', 'XL', 'Maroon', 850, 1899, 0, 12],
  ['Formal Cotton Shirt', 'Shirts', 'Oxford & Co', 'M', 'Sky Blue', 550, 1199, 0, 25],
  ['Linen Casual Shirt', 'Shirts', 'Oxford & Co', 'L', 'Beige', 600, 1399, 15, 2],
  ['Slim Fit Chinos', 'Trousers', 'Tailored', 'M', 'Khaki', 600, 1299, 0, 20],
  ['Printed Cotton Kurti', 'Ethnic Wear', 'Saanjh', 'M', 'Mustard', 350, 899, 0, 30],
  ['Anarkali Kurta Set', 'Ethnic Wear', 'Saanjh', 'L', 'Teal', 1100, 2499, 10, 8],
  ['Silk Blend Saree', 'Ethnic Wear', 'Saanjh', 'Free Size', 'Red', 1500, 3299, 0, 6],
  ['Wool Blend Knit Scarf', 'Accessories', 'Northwind', 'Free Size', 'Charcoal', 200, 499, 0, 0],
  ['Waterproof Winter Jacket', 'Jackets', 'Summit', 'XL', 'Olive', 1800, 3999, 0, 9],
  ['Leather Bomber Jacket', 'Jackets', 'Summit', 'L', 'Brown', 2600, 5499, 0, 1],
  ['Kids Cotton Frock', 'Kids', 'Little Joy', 'S', 'Pink', 250, 599, 0, 22],
  ['Sports Track Pants', 'Activewear', 'FitPro', 'XXL', 'Black', 400, 899, 5, 26],
];

const DEMO_CUSTOMERS = [
  ['Aarav Sharma', '9876543210'],
  ['Priya Verma', '9812345678'],
  ['Rohan Gupta', '9898989898'],
  ['Sneha Iyer', '9765432109'],
  ['Mohd. Faizan', '9123456780'],
];

/** First admin with their own shop, active for `months` months (no payment needed). */
async function ensureAdmin({ name, email, password, shopName = 'My Garment Shop', months = 12 }) {
  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) return { user: existing, created: false };
  const { createShop } = require('../services/shopService');
  const { user } = await createShop({ shopName, ownerName: name, email, password, plan: 'yearly', activeMonths: months });
  return { user, created: true };
}

/**
 * Sample products, customers and a month of sales for the current shop.
 * `resume`: carry on a run that was cut short (the demo shop on serverless) instead of
 * skipping a shop that already has products. Stops after `deadline` (ms timestamp);
 * returns true once everything exists.
 */
async function seedDemo(admin, log = console.log, { resume = false, deadline = Infinity } = {}) {
  if (!resume && (await Product.exists({}))) {
    log('[seed] products already exist, skipping demo data');
    return true;
  }
  const outOfTime = () => Date.now() > deadline;
  await Setting.findOneAndUpdate(
    { key: 'shop' },
    { $set: { tagline: 'Style that fits your story', address: '12, MG Road, Near City Mall, Bengaluru - 560001', phone: '+91 98765 43210', email: 'hello@softdeals.in', gstin: '29ABCDE1234F1Z5' } },
    { upsert: true, setDefaultsOnInsert: true }
  );

  let added = 0;
  for (const [name, category, brand, size, color, purchasePrice, sellingPrice, discount, quantity] of DEMO_PRODUCTS) {
    if (await Product.exists({ name, size, color })) continue;
    if (outOfTime()) return false;
    await createProduct({ name, category, brand, size, color, purchasePrice, sellingPrice, discount, quantity, lowStockThreshold: 5, description: `${brand} ${name} in ${color}.` }, admin);
    added++;
  }
  const known = new Set((await Customer.find({}, 'mobile').lean()).map((c) => c.mobile));
  const missing = DEMO_CUSTOMERS.filter(([, mobile]) => !known.has(mobile));
  if (missing.length) await Customer.insertMany(missing.map(([name, mobile]) => ({ name, mobile })));
  const customers = await Customer.find({ mobile: { $in: DEMO_CUSTOMERS.map(([, m]) => m) } }).sort({ _id: 1 });

  // A month of history so the dashboard and reports have something to show.
  // Bills are made in a fixed order, so a resumed run skips the ones already made.
  const alreadyMade = resume ? await Sale.countDocuments({}) : 0;
  const methods = ['CASH', 'UPI', 'UPI', 'CARD', 'CASH'];
  let made = 0;
  let slot = 0;
  for (let daysAgo = 27; daysAgo >= 0; daysAgo--) {
    const billsToday = 1 + ((daysAgo * 7) % 3);
    for (let b = 0; b < billsToday; b++) {
      if (slot++ < alreadyMade) continue;
      if (outOfTime()) return false;
      const fresh = await Product.find({ isDeleted: false, quantity: { $gt: 6 } });
      if (!fresh.length) break;
      const picks = [fresh[(daysAgo + b) % fresh.length], fresh[(daysAgo * 3 + b + 1) % fresh.length]].filter((p, i, arr) => arr.findIndex((x) => x.id === p.id) === i);
      const customer = (daysAgo + b) % 2 === 0 ? customers[(daysAgo + b) % customers.length] : null;
      const sale = await createSale(
        {
          items: picks.map((p) => ({ productId: p.id, quantity: 1 + ((daysAgo + b) % 2), discountType: 'percent', discountValue: p.discount })),
          customerId: customer?.id,
          paymentMethod: methods[(daysAgo + b) % methods.length],
          overallDiscountType: 'flat',
          overallDiscountValue: b === 1 ? 50 : 0,
        },
        admin
      );
      const when = new Date();
      when.setDate(when.getDate() - daysAgo);
      when.setHours(10 + b * 3, (daysAgo * 13) % 60, 0, 0);
      if (when > new Date()) when.setTime(Date.now() - (b + 1) * 60000);
      // Native driver: Mongoose treats createdAt as immutable.
      await Sale.collection.updateOne({ _id: sale._id }, { $set: { createdAt: when, updatedAt: when } });
      await StockMovement.collection.updateMany({ sale: sale._id }, { $set: { createdAt: when } });
      made++;
    }
  }
  log(`[seed] demo data: ${added} products, ${missing.length} customers, ${made} sales added`);
  return true;
}

module.exports = { ensureAdmin, seedDemo };
