const { AsyncLocalStorage } = require('async_hooks');
const mongoose = require('mongoose');

/**
 * Multi-tenancy: every subscriber shop sees only its own data.
 *
 * `protect` runs each request inside a tenant context holding the user's shop.
 * The `tenantPlugin` (applied to every shop-owned model) then:
 *   - adds `shop: <id>` to every find / count / update / delete / distinct filter,
 *   - prepends `{ $match: { shop } }` to every aggregate pipeline,
 *   - stamps `shop` on every new document (save, create, insertMany).
 *
 * A tenant model used with no context throws, so a forgotten scope fails
 * loudly instead of leaking data across shops. Scripts and platform code that
 * really need every shop's data use `runUnscoped`.
 */
const store = new AsyncLocalStorage();

const toId = (id) => (id instanceof mongoose.Types.ObjectId ? id : new mongoose.Types.ObjectId(String(id)));

/** Run `fn` with all tenant models scoped to `shopId`. */
const runAsShop = (shopId, fn) => store.run({ shop: toId(shopId) }, fn);

/** Run `fn` with tenant scoping switched off (platform admin, migrations). */
const runUnscoped = (fn) => store.run({ unscoped: true }, fn);

const currentShop = () => store.getStore()?.shop || null;

function scope(modelName) {
  const ctx = store.getStore();
  if (ctx?.unscoped) return null;
  if (!ctx?.shop) throw new Error(`[tenant] ${modelName} used outside a shop context`);
  return ctx.shop;
}

const QUERY_OPS = ['find', 'findOne', 'findOneAndUpdate', 'findOneAndDelete', 'findOneAndReplace', 'countDocuments', 'updateOne', 'updateMany', 'deleteOne', 'deleteMany', 'replaceOne', 'distinct'];

function tenantPlugin(schema) {
  schema.add({ shop: { type: mongoose.Schema.Types.ObjectId, ref: 'Shop', required: true, index: true, immutable: true } });

  schema.pre(QUERY_OPS, { document: false, query: true }, function scopeQuery() {
    const shop = scope(this.model.modelName);
    if (shop) this.where({ shop });
  });

  schema.pre('aggregate', function scopeAggregate() {
    const shop = scope(this._model?.modelName || 'aggregate');
    if (shop) this.pipeline().unshift({ $match: { shop } });
  });

  schema.pre('validate', function stampShop() {
    if (this.isNew && !this.shop) {
      const shop = scope(this.constructor.modelName);
      if (shop) this.shop = shop;
    }
  });

  schema.pre('insertMany', function stampMany(next, docs) {
    try {
      const shop = scope(this.modelName);
      if (shop) for (const d of Array.isArray(docs) ? docs : [docs]) if (!d.shop) d.shop = shop;
      next();
    } catch (err) {
      next(err);
    }
  });
}

module.exports = { tenantPlugin, runAsShop, runUnscoped, currentShop, toId };
