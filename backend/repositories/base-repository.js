/**
 * Zeyad For Business — Base Repository
 * 
 * COMPATIBILITY ABSTRACTION NOTICE:
 * This base class defines a synchronous interface for database repositories.
 * SQLite adapters implement these methods synchronously using better-sqlite3.
 * 
 * When PostgreSQL is introduced in a future phase, a separate async interface
 * will be designed. This class does NOT pretend to make SQLite async.
 * 
 * PURPOSE:
 * - Portability: isolate SQL from business logic
 * - Maintainability: one place per domain for all queries
 * - Testability: repositories can be mocked in tests
 * 
 * This class is NOT meant to provide performance benefits.
 * It is a structural abstraction only.
 */

class BaseRepository {
  /**
   * @param {import('better-sqlite3').Database} db - The database instance
   */
  constructor(db) {
    if (!db) {
      throw new Error('BaseRepository requires a database instance');
    }
    this.db = db;
  }
}

module.exports = BaseRepository;
