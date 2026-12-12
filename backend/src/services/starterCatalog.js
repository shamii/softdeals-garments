const Product = require('../models/Product');
const StockMovement = require('../models/StockMovement');
const { reserveSequence } = require('../models/Counter');

/**
 * Starter catalogue given to every new subscriber, so the shop can try
 * billing straight away. The shop edits prices and stock, or removes items.
 * [name, category, size, color, purchasePrice, sellingPrice, quantity]
 */
const STARTER_PRODUCTS = [
  ['Round Neck Cotton T-Shirt', 'T-Shirts', 'M', 'White', 180, 399, 20],
  ['Round Neck Cotton T-Shirt', 'T-Shirts', 'L', 'Black', 180, 399, 20],
  ['Round Neck Cotton T-Shirt', 'T-Shirts', 'XL', 'Navy', 180, 399, 15],
  ['Polo T-Shirt', 'T-Shirts', 'M', 'Maroon', 260, 599, 12],
  ['Polo T-Shirt', 'T-Shirts', 'L', 'Grey', 260, 599, 12],
  ['Graphic Print T-Shirt', 'T-Shirts', 'L', 'Olive', 220, 499, 15],
  ['V-Neck T-Shirt', 'T-Shirts', 'M', 'Sky Blue', 190, 449, 10],
  ['Formal Cotton Shirt', 'Shirts', 'M', 'White', 450, 999, 12],
  ['Formal Cotton Shirt', 'Shirts', 'L', 'Light Blue', 450, 999, 12],
  ['Checked Casual Shirt', 'Shirts', 'L', 'Red', 400, 899, 10],
  ['Checked Casual Shirt', 'Shirts', 'XL', 'Green', 400, 899, 8],
  ['Linen Casual Shirt', 'Shirts', 'M', 'Beige', 550, 1199, 8],
  ['Denim Shirt', 'Shirts', 'L', 'Blue', 520, 1099, 8],
  ['Slim Fit Jeans', 'Jeans', 'M', 'Dark Blue', 600, 1299, 15],
  ['Slim Fit Jeans', 'Jeans', 'L', 'Black', 600, 1299, 15],
  ['Regular Fit Jeans', 'Jeans', 'XL', 'Light Blue', 580, 1199, 10],
  ['Ladies Skinny Jeans', 'Jeans', 'S', 'Blue', 550, 1199, 10],
  ['Cotton Chinos', 'Trousers', 'M', 'Khaki', 520, 1099, 10],
  ['Cotton Chinos', 'Trousers', 'L', 'Navy', 520, 1099, 10],
  ['Formal Trousers', 'Trousers', 'L', 'Charcoal', 600, 1299, 8],
  ['Cargo Pants', 'Trousers', 'XL', 'Olive', 550, 1199, 8],
  ['Track Pants', 'Activewear', 'L', 'Black', 300, 699, 15],
  ['Track Pants', 'Activewear', 'XL', 'Grey', 300, 699, 12],
  ['Sports Shorts', 'Activewear', 'M', 'Navy', 180, 399, 15],
  ['Gym Vest', 'Activewear', 'L', 'Black', 150, 349, 12],
  ['Printed Cotton Kurti', 'Ethnic Wear', 'M', 'Mustard', 350, 799, 15],
  ['Printed Cotton Kurti', 'Ethnic Wear', 'L', 'Pink', 350, 799, 15],
  ['Anarkali Kurta Set', 'Ethnic Wear', 'L', 'Teal', 1000, 2299, 6],
  ['Palazzo Pants', 'Ethnic Wear', 'Free Size', 'White', 250, 599, 12],
  ['Cotton Saree', 'Ethnic Wear', 'Free Size', 'Red', 800, 1799, 8],
  ['Silk Blend Saree', 'Ethnic Wear', 'Free Size', 'Maroon', 1400, 2999, 5],
  ['Mens Cotton Kurta', 'Ethnic Wear', 'L', 'Cream', 450, 999, 10],
  ['Leggings', 'Ladies Wear', 'Free Size', 'Black', 120, 299, 25],
  ['Ladies Top', 'Ladies Wear', 'M', 'Lavender', 250, 599, 12],
  ['Ladies Top', 'Ladies Wear', 'S', 'Peach', 250, 599, 12],
  ['Floral Maxi Dress', 'Ladies Wear', 'M', 'Blue', 650, 1499, 6],
  ['Pullover Hoodie', 'Winter Wear', 'L', 'Grey', 700, 1499, 8],
  ['Zip-Up Sweatshirt', 'Winter Wear', 'XL', 'Black', 650, 1399, 8],
  ['Puffer Jacket', 'Winter Wear', 'L', 'Navy', 1500, 3299, 5],
  ['Wool Blend Sweater', 'Winter Wear', 'M', 'Brown', 700, 1499, 6],
  ['Denim Jacket', 'Jackets', 'L', 'Blue', 1100, 2399, 5],
  ['Kids Cotton T-Shirt', 'Kids', 'S', 'Yellow', 120, 299, 15],
  ['Kids Frock', 'Kids', 'S', 'Pink', 250, 599, 10],
  ['Kids Jeans', 'Kids', 'S', 'Blue', 280, 649, 10],
  ['Kids Night Suit', 'Kids', 'S', 'Sky Blue', 220, 499, 10],
  ['Cotton Boxer Shorts', 'Innerwear', 'L', 'Assorted', 90, 199, 25],
  ['Cotton Vest', 'Innerwear', 'M', 'White', 70, 149, 30],
  ['Cotton Socks (Pack of 3)', 'Accessories', 'Free Size', 'Assorted', 90, 199, 25],
  ['Woollen Muffler', 'Accessories', 'Free Size', 'Charcoal', 150, 349, 10],
  ['Leather Belt', 'Accessories', 'Free Size', 'Brown', 200, 499, 12],
];

/** Add the starter catalogue to the current shop (call inside its tenant context). */
async function addStarterProducts(user) {
  if (await Product.exists({})) return 0; // only for a shop that has no products yet
  const last = await reserveSequence('product', STARTER_PRODUCTS.length);
  const first = last - STARTER_PRODUCTS.length + 1;

  const docs = STARTER_PRODUCTS.map(([name, category, size, color, purchasePrice, sellingPrice, quantity], i) => ({
    code: `P${first + i}`,
    name,
    category,
    size,
    color,
    purchasePrice,
    sellingPrice,
    quantity,
    lowStockThreshold: 5,
    createdBy: user?._id,
    priceHistory: [{ purchasePrice, sellingPrice, discount: 0, changedBy: user?._id }],
  }));
  const products = await Product.insertMany(docs);
  await StockMovement.insertMany(
    products.map((p) => ({ product: p._id, productCode: p.code, productName: p.name, type: 'INITIAL', quantity: p.quantity, before: 0, after: p.quantity, note: 'Opening stock (starter catalogue)', performedBy: user?._id }))
  );
  return products.length;
}

module.exports = { addStarterProducts, STARTER_PRODUCTS };
