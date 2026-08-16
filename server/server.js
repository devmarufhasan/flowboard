require('dotenv').config()

const bcrypt = require('bcrypt')
const cookieParser = require('cookie-parser')
const cors = require('cors')
const express = require('express')
const rateLimit = require('express-rate-limit')
const helmet = require('helmet')
const session = require('express-session')
const MySQLStoreFactory = require('express-mysql-session')
const mysql = require('mysql2/promise')

const app = express()
const PORT = Number(process.env.PORT || 5000)
const isProduction = process.env.NODE_ENV === 'production'
const allowedStatuses = new Set(['TODO', 'IN_PROGRESS', 'REVIEW', 'DONE'])
const allowedPriorities = new Set(['LOW', 'MEDIUM', 'HIGH'])

const dbOptions = {
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || 'password',
  database: process.env.DB_NAME || 'task_manager',
}

const pool = mysql.createPool({
  ...dbOptions,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  charset: 'utf8mb4',
})

const MySQLStore = MySQLStoreFactory(session)
const sessionStore = new MySQLStore(
  {
    createDatabaseTable: true,
    expiration: 1000 * 60 * 60 * 24 * 7,
    schema: {
      tableName: 'sessions',
      columnNames: { session_id: 'session_id', expires: 'expires', data: 'data' },
    },
  },
  pool,
)

if (isProduction) app.set('trust proxy', 1)

app.use(helmet())
app.use(
  cors({
    origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  }),
)
app.use(express.json({ limit: '100kb' }))
app.use(cookieParser())
app.use(
  session({
    name: 'flowboard.sid',
    secret: process.env.SESSION_SECRET || 'development-only-change-this-secret',
    store: sessionStore,
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? 'none' : 'lax',
      maxAge: 1000 * 60 * 60 * 24 * 7,
    },
  }),
)

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 50,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { message: 'Too many authentication attempts. Please try again later.' },
})

const asyncRoute = (handler) => (req, res, next) =>
  Promise.resolve(handler(req, res, next)).catch(next)

const requireAuth = (req, res, next) => {
  if (!req.session.user) return res.status(401).json({ message: 'Authentication required.' })
  next()
}

const cleanText = (value) => (typeof value === 'string' ? value.trim() : '')
const serializeUser = ({ id, name, email, created_at }) => ({ id, name, email, createdAt: created_at })
const serializeTask = (task) => ({
  id: task.id,
  title: task.title,
  description: task.description,
  priority: task.priority,
  status: task.status,
  position: task.position,
  createdAt: task.created_at,
  updatedAt: task.updated_at,
})

app.get('/api/health', asyncRoute(async (_req, res) => {
  await pool.query('SELECT 1')
  res.json({ status: 'ok' })
}))

app.post('/api/register', authLimiter, asyncRoute(async (req, res) => {
  const name = cleanText(req.body.name)
  const email = cleanText(req.body.email).toLowerCase()
  const password = typeof req.body.password === 'string' ? req.body.password : ''

  if (name.length < 2 || name.length > 100) {
    return res.status(400).json({ message: 'Name must be between 2 and 100 characters.' })
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255) {
    return res.status(400).json({ message: 'Enter a valid email address.' })
  }
  if (password.length < 8 || password.length > 72) {
    return res.status(400).json({ message: 'Password must be between 8 and 72 characters.' })
  }

  const [existing] = await pool.execute('SELECT id FROM users WHERE email = ? LIMIT 1', [email])
  if (existing.length) return res.status(409).json({ message: 'An account with this email already exists.' })

  const hash = await bcrypt.hash(password, 12)
  const [result] = await pool.execute(
    'INSERT INTO users (name, email, password) VALUES (?, ?, ?)',
    [name, email, hash],
  )
  const user = { id: result.insertId, name, email }
  req.session.user = user
  await new Promise((resolve, reject) => req.session.save((error) => (error ? reject(error) : resolve())))
  res.status(201).json({ user })
}))

app.post('/api/login', authLimiter, asyncRoute(async (req, res) => {
  const email = cleanText(req.body.email).toLowerCase()
  const password = typeof req.body.password === 'string' ? req.body.password : ''
  const [rows] = await pool.execute('SELECT * FROM users WHERE email = ? LIMIT 1', [email])
  const userRecord = rows[0]

  if (!userRecord || !(await bcrypt.compare(password, userRecord.password))) {
    return res.status(401).json({ message: 'Invalid email or password.' })
  }

  await new Promise((resolve, reject) => req.session.regenerate((error) => (error ? reject(error) : resolve())))
  req.session.user = serializeUser(userRecord)
  await new Promise((resolve, reject) => req.session.save((error) => (error ? reject(error) : resolve())))
  res.json({ user: req.session.user })
}))

app.post('/api/logout', (req, res, next) => {
  req.session.destroy((error) => {
    if (error) return next(error)
    res.clearCookie('flowboard.sid', {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? 'none' : 'lax',
    })
    res.status(204).send()
  })
})

app.get('/api/check-session', (req, res) => {
  if (!req.session.user) return res.status(401).json({ authenticated: false })
  res.json({ authenticated: true, user: req.session.user })
})

app.get('/api/tasks', requireAuth, asyncRoute(async (req, res) => {
  const [tasks] = await pool.execute(
    `SELECT id, title, description, priority, status, position, created_at, updated_at
     FROM tasks WHERE user_id = ? ORDER BY status, position, created_at`,
    [req.session.user.id],
  )
  res.json({ tasks: tasks.map(serializeTask) })
}))

app.get('/api/tasks/:id', requireAuth, asyncRoute(async (req, res) => {
  const [[task]] = await pool.execute(
    `SELECT id, title, description, priority, status, position, created_at, updated_at
     FROM tasks WHERE id = ? AND user_id = ?`,
    [req.params.id, req.session.user.id],
  )
  if (!task) return res.status(404).json({ message: 'Task not found.' })
  res.json({ task: serializeTask(task) })
}))

app.post('/api/tasks', requireAuth, asyncRoute(async (req, res) => {
  const title = cleanText(req.body.title)
  const description = cleanText(req.body.description)
  const priority = cleanText(req.body.priority).toUpperCase() || 'MEDIUM'
  const status = cleanText(req.body.status).toUpperCase() || 'TODO'

  if (!title || title.length > 150) return res.status(400).json({ message: 'Title is required and must be 150 characters or fewer.' })
  if (description.length > 5000) return res.status(400).json({ message: 'Description must be 5,000 characters or fewer.' })
  if (!allowedPriorities.has(priority)) return res.status(400).json({ message: 'Invalid priority.' })
  if (!allowedStatuses.has(status)) return res.status(400).json({ message: 'Invalid status.' })

  const [[{ nextPosition }]] = await pool.execute(
    'SELECT COALESCE(MAX(position), -1) + 1 AS nextPosition FROM tasks WHERE user_id = ? AND status = ?',
    [req.session.user.id, status],
  )
  const [result] = await pool.execute(
    'INSERT INTO tasks (user_id, title, description, priority, status, position) VALUES (?, ?, ?, ?, ?, ?)',
    [req.session.user.id, title, description, priority, status, nextPosition],
  )
  const [[task]] = await pool.execute('SELECT * FROM tasks WHERE id = ?', [result.insertId])
  res.status(201).json({ task: serializeTask(task) })
}))

app.put('/api/tasks/:id', requireAuth, asyncRoute(async (req, res) => {
  const title = cleanText(req.body.title)
  const description = cleanText(req.body.description)
  const priority = cleanText(req.body.priority).toUpperCase()

  if (!title || title.length > 150) return res.status(400).json({ message: 'Title is required and must be 150 characters or fewer.' })
  if (description.length > 5000) return res.status(400).json({ message: 'Description must be 5,000 characters or fewer.' })
  if (!allowedPriorities.has(priority)) return res.status(400).json({ message: 'Invalid priority.' })

  const [result] = await pool.execute(
    'UPDATE tasks SET title = ?, description = ?, priority = ? WHERE id = ? AND user_id = ?',
    [title, description, priority, req.params.id, req.session.user.id],
  )
  if (!result.affectedRows) return res.status(404).json({ message: 'Task not found.' })
  const [[task]] = await pool.execute('SELECT * FROM tasks WHERE id = ? AND user_id = ?', [req.params.id, req.session.user.id])
  res.json({ task: serializeTask(task) })
}))

app.patch('/api/tasks/:id/status', requireAuth, asyncRoute(async (req, res) => {
  const status = cleanText(req.body.status).toUpperCase()
  const position = Number.isInteger(req.body.position) && req.body.position >= 0 ? req.body.position : 0
  if (!allowedStatuses.has(status)) return res.status(400).json({ message: 'Invalid status.' })

  const connection = await pool.getConnection()
  try {
    await connection.beginTransaction()
    const [owned] = await connection.execute(
      'SELECT id, status, position FROM tasks WHERE id = ? AND user_id = ? FOR UPDATE',
      [req.params.id, req.session.user.id],
    )
    if (!owned.length) {
      await connection.rollback()
      return res.status(404).json({ message: 'Task not found.' })
    }

    const old = owned[0]
    await connection.execute(
      'UPDATE tasks SET position = position - 1 WHERE user_id = ? AND status = ? AND position > ?',
      [req.session.user.id, old.status, old.position],
    )
    await connection.execute(
      'UPDATE tasks SET position = position + 1 WHERE user_id = ? AND status = ? AND position >= ?',
      [req.session.user.id, status, position],
    )
    await connection.execute(
      'UPDATE tasks SET status = ?, position = ? WHERE id = ? AND user_id = ?',
      [status, position, req.params.id, req.session.user.id],
    )
    await connection.commit()
    const [[task]] = await pool.execute('SELECT * FROM tasks WHERE id = ? AND user_id = ?', [req.params.id, req.session.user.id])
    res.json({ task: serializeTask(task) })
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    connection.release()
  }
}))

app.delete('/api/tasks/:id', requireAuth, asyncRoute(async (req, res) => {
  const [result] = await pool.execute('DELETE FROM tasks WHERE id = ? AND user_id = ?', [req.params.id, req.session.user.id])
  if (!result.affectedRows) return res.status(404).json({ message: 'Task not found.' })
  res.status(204).send()
}))

app.use((req, res) => res.status(404).json({ message: 'Route not found.' }))

app.use((error, _req, res, _next) => {
  console.error(error)
  if (error?.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'That value is already in use.' })
  res.status(500).json({ message: isProduction ? 'Something went wrong.' : error.message })
})

let server

const start = async () => {
  try {
    await pool.query('SELECT 1')
    await sessionStore.onReady()
    server = app.listen(PORT, () => console.log(`FlowBoard API listening on http://localhost:${PORT}`))
  } catch (error) {
    console.error('Unable to start FlowBoard API. Is MySQL running and has schema.sql been imported?', error.message)
    await pool.end()
    process.exit(1)
  }
}

const shutdown = (signal) => {
  console.log(`${signal} received. Shutting down gracefully.`)
  if (!server) return process.exit(0)
  server.close(async () => {
    await pool.end()
    sessionStore.close()
    process.exit(0)
  })
}

process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('SIGINT', () => shutdown('SIGINT'))

start()
