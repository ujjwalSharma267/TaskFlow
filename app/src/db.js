import pg from 'pg';

const { Pool } = pg;

export function createDatabase(config, logger) {
  const poolConfig = config.db.connectionString
    ? {
        connectionString: config.db.connectionString,
        ssl: config.db.ssl,
        max: config.db.max,
        idleTimeoutMillis: config.db.idleTimeoutMillis,
        connectionTimeoutMillis: config.db.connectionTimeoutMillis,
      }
    : {
        host: config.db.host,
        port: config.db.port,
        database: config.db.database,
        user: config.db.user,
        password: config.db.password,
        ssl: config.db.ssl,
        max: config.db.max,
        idleTimeoutMillis: config.db.idleTimeoutMillis,
        connectionTimeoutMillis: config.db.connectionTimeoutMillis,
      };

  const pool = new Pool(poolConfig);

  pool.on('error', (err) => {
    logger.error({ err }, 'Unexpected PostgreSQL idle client error');
  });

  async function initSchema() {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS tasks (
        id SERIAL PRIMARY KEY,
        title VARCHAR(160) NOT NULL,
        done BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
  }

  async function ping() {
    await pool.query('SELECT 1');
    return true;
  }

  async function listTasks() {
    const result = await pool.query(
      'SELECT id, title, done, created_at, updated_at FROM tasks ORDER BY id DESC'
    );
    return result.rows;
  }

  async function createTask(title) {
    const result = await pool.query(
      'INSERT INTO tasks (title) VALUES ($1) RETURNING id, title, done, created_at, updated_at',
      [title]
    );
    return result.rows[0];
  }

  async function updateTask(id, { title, done }) {
    const fields = [];
    const values = [];

    if (typeof title === 'string') {
      values.push(title);
      fields.push(`title = $${values.length}`);
    }
    if (typeof done === 'boolean') {
      values.push(done);
      fields.push(`done = $${values.length}`);
    }

    if (fields.length === 0) {
      return null;
    }

    fields.push('updated_at = NOW()');
    values.push(id);

    const result = await pool.query(
      `UPDATE tasks SET ${fields.join(', ')} WHERE id = $${values.length}
       RETURNING id, title, done, created_at, updated_at`,
      values
    );
    return result.rows[0] ?? null;
  }

  async function deleteTask(id) {
    const result = await pool.query('DELETE FROM tasks WHERE id = $1 RETURNING id', [id]);
    return result.rowCount > 0;
  }

  async function close() {
    await pool.end();
  }

  return {
    pool,
    initSchema,
    ping,
    listTasks,
    createTask,
    updateTask,
    deleteTask,
    close,
  };
}
