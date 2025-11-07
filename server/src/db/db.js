/**
 * 数据库连接管理
 */
import pg from 'pg'
import 'dotenv/config'

const { Pool } = pg

// 创建数据库连接池（优化版）
const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432'),
  database: process.env.DB_NAME || 'speckle_lite',
  user: process.env.DB_USER || 'speckle',
  password: process.env.DB_PASSWORD || 'speckle',
  max: 50, // ⚡ 增加最大连接数（从20提升到50）
  min: 5,  // 最小连接数
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000, // ⚡ 增加连接超时时间
  statement_timeout: 60000, // 60秒语句超时
})

// 连接错误处理
pool.on('error', (err) => {
  console.error('数据库连接池错误:', err)
})

// 测试数据库连接
export async function testConnection() {
  try {
    const client = await pool.connect()
    const result = await client.query('SELECT NOW()')
    console.log('✅ 数据库连接成功:', result.rows[0].now)
    client.release()
    return true
  } catch (err) {
    console.error('❌ 数据库连接失败:', err.message)
    return false
  }
}

// 查询辅助函数
export async function query(text, params) {
  const start = Date.now()
  try {
    const res = await pool.query(text, params)
    const duration = Date.now() - start
    if (process.env.LOG_LEVEL === 'debug') {
      console.log('执行查询:', { text, duration, rows: res.rowCount })
    }
    return res
  } catch (err) {
    console.error('查询错误:', { text, error: err.message })
    throw err
  }
}

// 事务辅助函数
export async function transaction(callback) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const result = await callback(client)
    await client.query('COMMIT')
    return result
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}

// 关闭连接池
export async function close() {
  await pool.end()
  console.log('数据库连接池已关闭')
}

export default pool

