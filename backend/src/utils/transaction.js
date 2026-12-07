const mongoose = require('mongoose');
const { supportsTransactions } = require('../config/db');

/**
 * Run `work(session, onRollback)` atomically.
 *
 * - On a replica set / Atlas: a real multi-document transaction. `session`
 *   must be passed to every query; `onRollback` is a no-op.
 * - On a standalone mongod: `session` is null. Every write in `work` must be
 *   individually atomic (conditional updates), and register an undo function
 *   via `onRollback(fn)`. If `work` throws, the undo functions run in reverse.
 */
async function withTransaction(work) {
  if (!supportsTransactions()) {
    const undo = [];
    try {
      return await work(null, (fn) => undo.push(fn));
    } catch (err) {
      for (const fn of undo.reverse()) {
        try {
          await fn();
        } catch (undoErr) {
          console.error('[tx] compensation step failed:', undoErr);
        }
      }
      throw err;
    }
  }

  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session, () => {});
    });
    return result;
  } finally {
    await session.endSession();
  }
}

module.exports = { withTransaction };
