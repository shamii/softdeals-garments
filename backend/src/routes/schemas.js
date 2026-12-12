const { z, objectId } = require('../middleware/validate');
const { SIZES } = require('../models/Product');
const { PAYMENT_METHODS } = require('../models/Sale');
const { MOVEMENT_TYPES } = require('../models/StockMovement');

// multipart/form-data sends everything as strings; these coerce safely.
const bool = z.preprocess((v) => (v === 'true' || v === '1' ? true : v === 'false' || v === '0' ? false : v), z.boolean());
const money = z.coerce.number({ invalid_type_error: 'Must be a number' }).min(0, 'Cannot be negative').max(10_000_000);
const int = (min = 0) => z.coerce.number().int('Must be a whole number').min(min);
const str = (max) => z.string().trim().max(max);
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const listQuery = { page: z.coerce.number().int().min(1).optional(), limit: z.coerce.number().int().min(1).max(200).optional() };

const product = {
  name: str(120).min(2, 'Name is too short'),
  category: str(60).min(1, 'Category is required'),
  brand: str(60).optional(),
  size: z.enum(SIZES, { errorMap: () => ({ message: `Size must be one of ${SIZES.join(', ')}` }) }),
  color: str(40).optional(),
  purchasePrice: money,
  sellingPrice: money,
  discount: z.coerce.number().min(0).max(100, 'Discount is a percentage (0-100)').optional(),
  quantity: int(0).optional(),
  lowStockThreshold: int(0).optional(),
  description: str(2000).optional(),
};

module.exports = {
  login: z.object({ email: z.string().trim().toLowerCase().email('Enter a valid email'), password: z.string().min(1, 'Password is required') }),
  changePassword: z.object({
    currentPassword: z.string().min(1),
    newPassword: z
      .string()
      .min(8, 'New password must be at least 8 characters')
      .regex(/[A-Za-z]/, 'Include at least one letter')
      .regex(/\d/, 'Include at least one number'),
  }),

  productCreate: z.object(product),
  // Code and quantity are NOT editable here: codes are permanent, stock moves via inventory endpoints.
  productUpdate: z
    .object({ ...Object.fromEntries(Object.entries(product).filter(([k]) => k !== 'quantity').map(([k, v]) => [k, v.optional()])), removeImage: bool.optional() })
    .strict('Unknown field (product code and stock cannot be edited here)'),
  productPrice: z
    .object({ purchasePrice: money.optional(), sellingPrice: money.optional(), discount: z.coerce.number().min(0).max(100).optional() })
    .refine((v) => Object.values(v).some((x) => x !== undefined), 'Provide at least one price to update'),
  // Percentage change applied to every product's selling price (negative = decrease).
  productBulkPrice: z.object({
    percent: z.coerce
      .number({ invalid_type_error: 'Enter a percentage' })
      .min(-90, 'Cannot decrease by more than 90%')
      .max(500, 'Cannot increase by more than 500%')
      .refine((v) => v !== 0, 'Percentage cannot be 0'),
  }),
  productQuery: z.object({
    ...listQuery,
    search: str(100).optional(),
    category: str(60).optional(),
    size: z.enum(SIZES).optional(),
    stock: z.enum(['in', 'low', 'out']).optional(),
    sort: z.enum(['newest', 'oldest', 'name', 'code', 'price_asc', 'price_desc', 'stock_asc', 'stock_desc']).optional(),
  }),

  restock: z.object({ quantity: int(1), purchasePrice: money.optional(), note: str(300).optional() }),
  adjust: z.object({ direction: z.enum(['IN', 'OUT']), quantity: int(1), reason: str(300).min(3, 'Reason is required') }),
  movementQuery: z.object({
    ...listQuery,
    product: objectId.optional(),
    type: z.enum(MOVEMENT_TYPES).optional(),
    search: str(100).optional(),
    from: dateStr.optional(),
    to: dateStr.optional(),
  }),

  saleCreate: z.object({
    items: z
      .array(
        z.object({
          productId: objectId,
          quantity: z.number().int().min(1, 'Quantity must be at least 1').max(10000),
          discountType: z.enum(['percent', 'flat']).optional(),
          discountValue: z.number().min(0).optional(),
        })
      )
      .min(1, 'Add at least one product to the bill')
      .max(200),
    customerId: objectId.optional(),
    customer: z.object({ name: str(80).optional(), mobile: z.string().regex(/^\d{10,15}$/, 'Mobile must be 10-15 digits') }).optional(),
    overallDiscountType: z.enum(['percent', 'flat']).optional(),
    overallDiscountValue: z.number().min(0).optional(),
    gstEnabled: z.boolean().optional(),
    gstRate: z.number().min(0).max(28).optional(),
    paymentMethod: z.enum(PAYMENT_METHODS),
    paymentReference: str(100).optional(),
    amountReceived: z.number().min(0).optional(),
    notes: str(500).optional(),
  }),
  saleCancel: z.object({ reason: str(300).min(3, 'Please give a reason for cancelling') }),
  saleQuery: z.object({
    ...listQuery,
    search: str(100).optional(),
    from: dateStr.optional(),
    to: dateStr.optional(),
    status: z.enum(['COMPLETED', 'CANCELLED']).optional(),
    paymentMethod: z.enum(PAYMENT_METHODS).optional(),
    customer: objectId.optional(),
  }),

  customer: z.object({
    name: str(80).min(2, 'Name is required'),
    mobile: z.string().trim().regex(/^\d{10,15}$/, 'Mobile must be 10-15 digits'),
    email: z.union([z.literal(''), z.string().trim().toLowerCase().email('Invalid email')]).optional(),
    address: str(300).optional(),
    notes: str(500).optional(),
    whatsappOptIn: z.boolean().optional(),
  }),
  customerQuery: z.object({ ...listQuery, search: str(100).optional(), sort: z.enum(['spent', 'recent', 'name', 'newest']).optional() }),

  settings: z
    .object({
      shopName: str(80).min(1),
      tagline: str(120),
      address: str(300),
      phone: str(40),
      email: z.union([z.literal(''), z.string().trim().email()]),
      gstin: z.union([z.literal(''), z.string().trim().toUpperCase().regex(/^[0-9A-Z]{15}$/, 'GSTIN must be 15 characters')]),
      gstEnabled: bool,
      gstRate: z.coerce.number().min(0).max(28),
      invoicePrefix: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{1,8}$/, 'Prefix: 1-8 letters/numbers'),
      invoiceFooter: str(200),
      returnPolicy: str(300),
      defaultPrintFormat: z.enum(['thermal', 'a4']),
      loyaltyEnabled: bool,
      loyaltyAmountPerPoint: z.coerce.number().min(1),
      defaultLowStockThreshold: int(0),
      whatsappCountryCode: z.string().trim().regex(/^\d{1,4}$/, 'Country code: 1-4 digits, e.g. 91'),
      removeLogo: bool,
    })
    .partial(),

  // WhatsApp offers
  offerAudience: z.object({
    audience: z.enum(['all', 'top', 'inactive', 'loyal']).default('all'),
    minSpent: z.coerce.number().min(0).optional(),
    inactiveDays: z.coerce.number().int().min(1).max(3650).optional(),
    minPoints: z.coerce.number().int().min(0).optional(),
  }),
  offerCreate: z.object({
    title: str(80).min(2, 'Give the offer a title'),
    message: z.string().trim().min(5, 'Write the offer message').max(900, 'Keep the message under 900 characters'),
    validTill: dateStr.optional(),
    audience: z.enum(['all', 'top', 'inactive', 'loyal']).default('all'),
    minSpent: z.coerce.number().min(0).optional(),
    inactiveDays: z.coerce.number().int().min(1).max(3650).optional(),
    minPoints: z.coerce.number().int().min(0).optional(),
  }),
  offerMark: z.object({ status: z.enum(['pending', 'opened', 'sent']) }),
  // recipientId: send to one customer only; otherwise the next batch.
  offerSendApi: z.object({ retryFailed: z.boolean().optional(), recipientId: objectId.optional() }),

  reportQuery: z.object({ period: z.enum(['daily', 'weekly', 'monthly']).optional(), from: dateStr.optional(), to: dateStr.optional() }),

  // ---------- Subscriptions ----------
  signup: z.object({
    shopName: z.string().trim().min(2, 'Enter your shop name').max(80),
    ownerName: z.string().trim().min(2, 'Enter your name').max(80),
    email: z.string().trim().toLowerCase().email('Enter a valid email'),
    phone: z.string().trim().regex(/^\d{10,15}$/, 'Enter a valid mobile number'),
    city: z.string().trim().max(60).optional(),
    password: z.string().min(8, 'Password must be at least 8 characters').max(100),
    plan: z.enum(['monthly', 'quarterly', 'yearly']).default('monthly'),
  }),
  demoLogin: z.object({ role: z.enum(['admin', 'staff']) }),
  billingOrder: z.object({ plan: z.enum(['monthly', 'quarterly', 'yearly']) }),
  billingVerify: z.object({ orderId: z.string().trim().min(1).max(80), paymentId: z.string().trim().max(80).optional(), signature: z.string().trim().max(200).optional() }),
  platformShopUpdate: z
    .object({
      graceDays: z.coerce.number().int().min(1, 'Give at least 1 day').max(90, 'At most 90 grace days at a time').optional(),
      removeGrace: z.literal(true).optional(),
      extendMonths: z.coerce.number().int().min(1).max(36).optional(),
      suspend: z.string().trim().min(3, 'Give a reason for the suspension').max(200).optional(),
      reactivate: z.literal(true).optional(),
      note: z.string().trim().max(120).optional(),
    })
    .refine((b) => ['graceDays', 'removeGrace', 'extendMonths', 'suspend', 'reactivate'].filter((k) => b[k] !== undefined).length === 1, 'Choose exactly one action'),
  platformOffer: z
    .object({
      title: z.string().trim().min(3, 'Enter a title').max(80),
      message: z.string().trim().min(5, 'Enter a message').max(600),
      discountPercent: z.coerce.number().int().min(0).max(90).default(0),
      plans: z.array(z.enum(['monthly', 'quarterly', 'yearly'])).max(3).default([]),
      audience: z.enum(['all', 'active', 'grace', 'expired', 'pending', 'selected']),
      shopIds: z.array(z.string().regex(/^[a-f\d]{24}$/i, 'Invalid shop')).max(1000).default([]),
      validDays: z.coerce.number().int().min(1).max(365),
    })
    .refine((b) => b.audience !== 'selected' || b.shopIds.length > 0, { message: 'Pick at least one shop', path: ['shopIds'] }),
};
