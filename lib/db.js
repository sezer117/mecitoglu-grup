import pg from 'pg';
let pool;
export async function db(){const url=process.env.DATABASE_URL||process.env.POSTGRES_URL;if(!url)throw new Error('database not configured');pool ||= new pg.Pool({connectionString:url,max:3});await pool.query(`CREATE TABLE IF NOT EXISTS feedback(id BIGSERIAL PRIMARY KEY, created_at TIMESTAMPTZ DEFAULT now(), kind TEXT NOT NULL, city TEXT NOT NULL, branch TEXT NOT NULL, ratings JSONB NOT NULL, message TEXT NOT NULL, contact TEXT NOT NULL, status TEXT DEFAULT 'new')`);return pool}
