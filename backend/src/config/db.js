const mongoose = require('mongoose');

let transactionsSupported = false;

async function connectDB(uri) {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });

  // Multi-document transactions need a replica set or a sharded cluster.
  try {
    const hello = await mongoose.connection.db.command({ hello: 1 });
    transactionsSupported = Boolean(hello.setName || hello.msg === 'isdbgrid');
  } catch {
    transactionsSupported = false;
  }

  console.log(
    `[db] connected to ${mongoose.connection.name} ` +
      `(transactions ${transactionsSupported ? 'enabled' : 'unavailable: using compensating rollbacks'})`
  );
  return mongoose.connection;
}

const supportsTransactions = () => transactionsSupported;

module.exports = { connectDB, supportsTransactions };
