/**
 * Zeyad For Business — Transaction Manager
 * 
 * Provides a unified transaction interface that preserves atomicity
 * for SQLite while being extensible for PostgreSQL in the future.
 * 
 * DESIGN DECISIONS:
 * 
 * 1. SQLite transactions are SYNCHRONOUS and ATOMIC.
 *    better-sqlite3's db.transaction() takes a sync callback.
 *    We MUST NOT use async/await inside SQLite transactions.
 * 
 * 2. PostgreSQL transactions are ASYNC.
 *    pg client.query('BEGIN') ... client.query('COMMIT') are async.
 * 
 * 3. Solution: TransactionManager wraps the engine-specific transaction
 *    mechanism. Business logic passes a sync callback for SQLite.
 *    When PostgreSQL adapter is introduced, it will provide its own
 *    TransactionManager implementation with an async interface.
 * 
 * USAGE (SQLite):
 *   const tm = new SqliteTransactionManager(db);
 *   const result = tm.run((db) => {
 *     db.prepare('INSERT INTO orders ...').run(...);
 *     db.prepare('INSERT INTO order_items ...').run(...);
 *     return orderId;
 *   });
 *   // result is returned synchronously
 * 
 * CRITICAL RULES:
 * - Never use await inside tm.run() callback with SQLite
 * - The callback receives the db instance for direct use
 * - The callback MUST be synchronous for SQLite
 * - Errors inside the callback cause automatic ROLLBACK
 */

class SqliteTransactionManager {
  /**
   * @param {import('better-sqlite3').Database} db
   */
  constructor(db) {
    if (!db) {
      throw new Error('SqliteTransactionManager requires a database instance');
    }
    this.db = db;
  }

  /**
   * Execute a synchronous transaction.
   * The callback receives the db instance and must be fully synchronous.
   * On error, the transaction is automatically rolled back.
   * 
   * @param {(db: import('better-sqlite3').Database) => any} fn - Sync callback
   * @returns {any} The return value of the callback
   */
  run(fn) {
    const transaction = this.db.transaction(() => {
      return fn(this.db);
    });
    return transaction();
  }

  /**
   * Execute a synchronous transaction with custom arguments.
   * Useful when the transaction function needs parameters.
   * 
   * @param {Function} fn - Sync function to wrap in transaction
   * @param  {...any} args - Arguments to pass to fn
   * @returns {any} The return value of fn
   */
  runWithArgs(fn, ...args) {
    const transaction = this.db.transaction(fn);
    return transaction(...args);
  }
}

module.exports = { SqliteTransactionManager };
