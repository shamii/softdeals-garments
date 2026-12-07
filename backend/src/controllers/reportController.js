const Sale = require('../models/Sale');
const Product = require('../models/Product');
const Customer = require('../models/Customer');
const { env } = require('../config/env');
const { startOfDay, endOfDay, startOfMonth } = require('../utils/helpers');

const TZ = () => env.timezone;
const COMPLETED = { status: 'COMPLETED' };

const sumSales = async (match) => {
  const [r] = await Sale.aggregate([
    { $match: { ...COMPLETED, ...match } },
    {
      $group: {
        _id: null,
        count: { $sum: 1 },
        revenue: { $sum: '$grandTotal' },
        items: { $sum: '$totalQuantity' },
        cost: { $sum: '$costTotal' },
        taxable: { $sum: '$taxableAmount' },
      },
    },
  ]);
  return { count: r?.count || 0, revenue: r?.revenue || 0, items: r?.items || 0, profit: (r?.taxable || 0) - (r?.cost || 0) };
};

exports.dashboard = async (_req, res) => {
  const now = new Date();
  const today = startOfDay(now);
  const month = startOfMonth(now);
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const yesterday = new Date(today.getTime() - 86400000);
  const trendFrom = new Date(today.getTime() - 13 * 86400000);

  const [todayS, yesterdayS, monthS, lastMonthS, allTime, stock, lowStock, recent, trend, topProducts, payments, customers] =
    await Promise.all([
      sumSales({ createdAt: { $gte: today } }),
      sumSales({ createdAt: { $gte: yesterday, $lt: today } }),
      sumSales({ createdAt: { $gte: month } }),
      sumSales({ createdAt: { $gte: lastMonth, $lt: month } }),
      sumSales({}),
      Product.aggregate([
        { $match: { isDeleted: false } },
        {
          $group: {
            _id: null,
            products: { $sum: 1 },
            units: { $sum: '$quantity' },
            stockValue: { $sum: { $multiply: ['$quantity', '$purchasePrice'] } },
            outOfStock: { $sum: { $cond: [{ $eq: ['$quantity', 0] }, 1, 0] } },
            lowStock: { $sum: { $cond: [{ $and: [{ $gt: ['$quantity', 0] }, { $lte: ['$quantity', '$lowStockThreshold'] }] }, 1, 0] } },
          },
        },
      ]),
      Product.find({ isDeleted: false, $expr: { $lte: ['$quantity', '$lowStockThreshold'] } })
        .select('code name size color quantity lowStockThreshold category')
        .sort({ quantity: 1 })
        .limit(8),
      Sale.find().select('invoiceNo customerName grandTotal paymentMethod status createdAt totalQuantity').sort({ createdAt: -1 }).limit(8),
      Sale.aggregate([
        { $match: { ...COMPLETED, createdAt: { $gte: trendFrom } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: TZ() } },
            revenue: { $sum: '$grandTotal' },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Sale.aggregate([
        { $match: { ...COMPLETED, createdAt: { $gte: month } } },
        { $unwind: '$items' },
        { $group: { _id: '$items.code', name: { $first: '$items.name' }, size: { $first: '$items.size' }, quantity: { $sum: '$items.quantity' }, revenue: { $sum: '$items.total' } } },
        { $sort: { quantity: -1 } },
        { $limit: 6 },
      ]),
      Sale.aggregate([
        { $match: { ...COMPLETED, createdAt: { $gte: month } } },
        { $group: { _id: '$paymentMethod', amount: { $sum: '$grandTotal' }, count: { $sum: 1 } } },
        { $sort: { amount: -1 } },
      ]),
      Customer.countDocuments(),
    ]);

  // Fill missing days with zero so the trend line is continuous.
  const byDay = new Map(trend.map((d) => [d._id, d]));
  const series = [];
  for (let i = 0; i < 14; i++) {
    const d = new Date(trendFrom.getFullYear(), trendFrom.getMonth(), trendFrom.getDate() + i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    series.push({ date: key, revenue: byDay.get(key)?.revenue || 0, count: byDay.get(key)?.count || 0 });
  }

  res.json({
    success: true,
    data: {
      stock: stock[0] || { products: 0, units: 0, stockValue: 0, outOfStock: 0, lowStock: 0 },
      today: todayS,
      yesterday: yesterdayS,
      month: monthS,
      lastMonth: lastMonthS,
      allTime,
      customers,
      lowStock,
      recent,
      trend: series,
      topProducts,
      payments,
    },
  });
};

/** Sales grouped by day / week / month between two dates. */
exports.sales = async (req, res) => {
  const { period = 'daily' } = req.query;
  const now = new Date();
  const defaults = { daily: 29, weekly: 7 * 12 - 1, monthly: 365 };
  const from = req.query.from ? startOfDay(req.query.from) : startOfDay(new Date(now.getTime() - defaults[period] * 86400000));
  const to = req.query.to ? endOfDay(req.query.to) : endOfDay(now);
  const unit = { daily: 'day', weekly: 'week', monthly: 'month' }[period];
  const match = { ...COMPLETED, createdAt: { $gte: from, $lte: to } };

  const [rows, summary, payments, topProducts, categories, cancelled] = await Promise.all([
    Sale.aggregate([
      { $match: match },
      {
        $group: {
          _id: { $dateTrunc: { date: '$createdAt', unit, timezone: TZ(), startOfWeek: 'monday' } },
          invoices: { $sum: 1 },
          items: { $sum: '$totalQuantity' },
          gross: { $sum: '$subtotal' },
          discount: { $sum: { $add: ['$itemDiscountTotal', '$overallDiscountAmount'] } },
          gst: { $sum: '$gstAmount' },
          revenue: { $sum: '$grandTotal' },
          taxable: { $sum: '$taxableAmount' },
          cost: { $sum: '$costTotal' },
        },
      },
      { $sort: { _id: 1 } },
      { $addFields: { period: '$_id', profit: { $subtract: ['$taxable', '$cost'] } } },
      { $project: { _id: 0, taxable: 0 } },
    ]),
    Sale.aggregate([
      { $match: match },
      {
        $group: {
          _id: null,
          invoices: { $sum: 1 },
          items: { $sum: '$totalQuantity' },
          gross: { $sum: '$subtotal' },
          discount: { $sum: { $add: ['$itemDiscountTotal', '$overallDiscountAmount'] } },
          gst: { $sum: '$gstAmount' },
          revenue: { $sum: '$grandTotal' },
          taxable: { $sum: '$taxableAmount' },
          cost: { $sum: '$costTotal' },
        },
      },
    ]),
    Sale.aggregate([{ $match: match }, { $group: { _id: '$paymentMethod', amount: { $sum: '$grandTotal' }, count: { $sum: 1 } } }, { $sort: { amount: -1 } }]),
    Sale.aggregate([
      { $match: match },
      { $unwind: '$items' },
      { $group: { _id: '$items.code', name: { $first: '$items.name' }, size: { $first: '$items.size' }, quantity: { $sum: '$items.quantity' }, revenue: { $sum: '$items.total' } } },
      { $sort: { revenue: -1 } },
      { $limit: 10 },
    ]),
    Sale.aggregate([
      { $match: match },
      { $unwind: '$items' },
      { $group: { _id: { $ifNull: ['$items.category', 'Other'] }, quantity: { $sum: '$items.quantity' }, revenue: { $sum: '$items.total' } } },
      { $sort: { revenue: -1 } },
    ]),
    Sale.countDocuments({ status: 'CANCELLED', createdAt: { $gte: from, $lte: to } }),
  ]);

  const s = summary[0];
  res.json({
    success: true,
    data: {
      period,
      from,
      to,
      rows,
      summary: s
        ? { invoices: s.invoices, items: s.items, gross: s.gross, discount: s.discount, gst: s.gst, revenue: s.revenue, profit: s.taxable - s.cost, avgBill: s.revenue / s.invoices, cancelled }
        : { invoices: 0, items: 0, gross: 0, discount: 0, gst: 0, revenue: 0, profit: 0, avgBill: 0, cancelled },
      payments,
      topProducts,
      categories,
    },
  });
};
