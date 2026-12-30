require('dotenv').config();

const express = require('express');
const cors = require('cors');
const sql = require('./db');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const authenticateToken = require('./authMiddleware');
const swaggerUi = require('swagger-ui-express');
const swaggerSpec = require('./swagger');

const app = express();

app.use(cors());
app.use(express.json());
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      message: 'Invalid JSON format',
    });
  }

  next(err);
});

function validateJob(company, role, status) {
  const allowedStatuses = ['Applied', 'Interview', 'Offer', 'Rejected'];

  if (!company || typeof company !== 'string' || !company.trim()) {
    return 'Company name is required';
  }

  if (!role || typeof role !== 'string' || !role.trim()) {
    return 'Job role is required';
  }

  if (!allowedStatuses.includes(status)) {
    return 'Invalid status';
  }

  return null;
}

/**
 * @swagger
 * /:
 *   get:
 *     summary: Check API health
 *     tags: [Health]
 *     responses:
 *       200:
 *         description: API is running successfully
 */
app.get('/', (req, res) => {
  res.json({ message: 'Job Tracker API is running' });
});

/**
 * @swagger
 * /register:
 *   post:
 *     summary: Register a new user
 *     tags: [Authentication]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - name
 *               - email
 *               - password
 *             properties:
 *               name:
 *                 type: string
 *               email:
 *                 type: string
 *                 format: email
 *               password:
 *                 type: string
 *                 minLength: 8
 *     responses:
 *       201:
 *         description: User registered successfully
 *       400:
 *         description: Invalid or missing input
 *       409:
 *         description: Email already registered
 */
app.post('/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        message: 'Name, email and password are required',
      });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ message: 'Invalid email format' });
    }

    if (password.length < 8) {
      return res.status(400).json({
        message: 'Password must be at least 8 characters',
      });
    }

    const existingUser = await sql`
      SELECT id FROM users WHERE email = ${email}
    `;

    if (existingUser.length > 0) {
      return res.status(409).json({
        message: 'Email already registered',
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const result = await sql`
      INSERT INTO users (name, email, password)
      VALUES (${name}, ${email}, ${hashedPassword})
      RETURNING id, name, email, created_at
    `;

    res.status(201).json({
      message: 'User registered successfully',
      user: result[0],
    });
  } catch (error) {
    console.error('REGISTER ERROR:', error);
    res.status(500).json({ message: 'Registration failed' });
  }
});

/**
 * @swagger
 * /login:
 *   post:
 *     summary: Log in and receive a JWT token
 *     tags: [Authentication]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - password
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *               password:
 *                 type: string
 *     responses:
 *       200:
 *         description: Login successful
 *       400:
 *         description: Missing credentials
 *       401:
 *         description: Invalid email or password
 */
app.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        message: 'Email and password are required',
      });
    }

    const users = await sql`
      SELECT * FROM users WHERE email = ${email}
    `;

    if (users.length === 0) {
      return res.status(401).json({
        message: 'Invalid email or password',
      });
    }

    const user = users[0];

    const isPasswordValid = await bcrypt.compare(password, user.password);

    if (!isPasswordValid) {
      return res.status(401).json({
        message: 'Invalid email or password',
      });
    }

    const token = jwt.sign({ userId: user.id }, process.env.JWT_SECRET, {
      expiresIn: '7d',
    });

    res.json({
      message: 'Login Successful',
      token,
    });
  } catch (error) {
    console.error('LOGIN ERROR:', error);
    res.status(500).json({ message: 'Login failed' });
  }
});

/**
 * @swagger
 * /jobs:
 *   get:
 *     summary: Get all jobs for the logged-in user
 *     tags: [Jobs]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: List of jobs
 *       401:
 *         description: Missing or invalid authentication token
 */
app.get('/jobs', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;

    const jobs = await sql`
      SELECT * FROM jobs
      WHERE user_id = ${userId}
      ORDER BY id
    `;

    res.json(jobs);
  } catch (error) {
    console.error('GET JOBS ERROR:', error);
    res.status(500).json({ message: 'Failed to fetch jobs' });
  }
});

/**
 * @swagger
 * /jobs/search:
 *   get:
 *     summary: Search jobs by company name
 *     tags: [Jobs]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: company
 *         required: true
 *         schema:
 *           type: string
 *         description: Company name to search for
 *     responses:
 *       200:
 *         description: Matching jobs
 *       400:
 *         description: Company query is required
 *       401:
 *         description: Unauthorized
 */
app.get('/jobs/search', authenticateToken, async (req, res) => {
  try {
    const { company } = req.query;
    const userId = req.user.userId;

    if (!company) {
      return res.status(400).json({
        message: 'Company query is required',
      });
    }

    const jobs = await sql`
      SELECT * FROM jobs
      WHERE company ILIKE ${'%' + company + '%'}
      AND user_id = ${userId}
      ORDER BY id
    `;

    res.json(jobs);
  } catch (error) {
    console.error('SEARCH ERROR:', error);
    res.status(500).json({ message: 'Failed to search jobs' });
  }
});

/**
 * @swagger
 * /jobs/page:
 *   get:
 *     summary: Get jobs with pagination
 *     tags: [Jobs]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           default: 1
 *         description: Page number
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 5
 *           maximum: 50
 *         description: Number of jobs per page
 *     responses:
 *       200:
 *         description: Paginated jobs
 *       400:
 *         description: Invalid page or limit
 *       401:
 *         description: Unauthorized
 */
app.get('/jobs/page', authenticateToken, async (req, res) => {
  try {
    const page = req.query.page === undefined ? 1 : Number(req.query.page);
    const limit = req.query.limit === undefined ? 5 : Number(req.query.limit);
    const userId = req.user.userId;

    if (
      !Number.isInteger(page) ||
      !Number.isInteger(limit) ||
      page < 1 ||
      limit < 1 ||
      limit > 50
    ) {
      return res.status(400).json({
        message: 'Invalid page or limit',
      });
    }

    const offset = (page - 1) * limit;

    const jobs = await sql`
      SELECT * FROM jobs
      WHERE user_id = ${userId}
      ORDER BY id
      LIMIT ${limit}
      OFFSET ${offset}
    `;

    const count = await sql`
      SELECT COUNT(*) FROM jobs
      WHERE user_id = ${userId}
    `;

    const totalJobs = Number(count[0].count);

    res.json({
      page,
      limit,
      totalJobs,
      totalPages: Math.ceil(totalJobs / limit),
      jobs,
    });
  } catch (error) {
    console.error('PAGINATION ERROR:', error);
    res.status(500).json({
      message: 'Failed to fetch paginated jobs',
    });
  }
});

/**
 * @swagger
 * /jobs/{id}:
 *   get:
 *     summary: Get a specific job by ID
 *     tags: [Jobs]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Job details
 *       400:
 *         description: Invalid job ID
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Job not found
 */
app.get('/jobs/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;

    const jobId = Number(id);

    if (!Number.isInteger(jobId) || jobId < 1) {
      return res.status(400).json({ message: 'Invalid job ID' });
    }
    const userId = req.user.userId;

    const result = await sql`
    SELECT * FROM jobs
    WHERE id = ${jobId} AND user_id = ${userId}
    `;

    if (result.length === 0) {
      return res.status(404).json({ message: 'Job not found' });
    }

    res.json(result[0]);
  } catch (error) {
    console.error('GET JOB BY ID ERROR:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

/**
 * @swagger
 * /jobs:
 *   post:
 *     summary: Create a new job application
 *     tags: [Jobs]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - company
 *               - role
 *               - status
 *             properties:
 *               company:
 *                 type: string
 *               role:
 *                 type: string
 *               status:
 *                 type: string
 *                 enum: [Applied, Interview, Offer, Rejected]
 *     responses:
 *       201:
 *         description: Job created successfully
 *       400:
 *         description: Invalid job details
 *       401:
 *         description: Unauthorized
 */
app.post('/jobs', authenticateToken, async (req, res) => {
  try {
    const { company, role, status } = req.body;
    const validationError = validateJob(company, role, status);

    if (validationError) {
      return res.status(400).json({ message: validationError });
    }
    const userId = req.user.userId;
    const result = await sql`
      INSERT INTO jobs (company, role, status, user_id)
      VALUES (${company}, ${role}, ${status}, ${userId})
      RETURNING *
    `;

    res.status(201).json(result[0]);
  } catch (error) {
    console.error('POST JOB ERROR:', error);
    res.status(500).json({ message: 'Failed to create job' });
  }
});

/**
 * @swagger
 * /jobs/{id}:
 *   put:
 *     summary: Update a job's application status
 *     tags: [Jobs]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - status
 *             properties:
 *               status:
 *                 type: string
 *                 enum: [Applied, Interview, Offer, Rejected]
 *     responses:
 *       200:
 *         description: Job updated successfully
 *       400:
 *         description: Invalid job ID or status
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Job not found
 */
app.put('/jobs/:id', authenticateToken, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const userId = req.user.userId;
    const { status } = req.body;

    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ message: 'Invalid job ID' });
    }

    const allowedStatuses = ['Applied', 'Interview', 'Offer', 'Rejected'];

    if (!status || !allowedStatuses.includes(status)) {
      return res.status(400).json({ message: 'Invalid status' });
    }

    const result = await sql`
      UPDATE jobs
      SET status = ${status}
      WHERE id = ${id} AND user_id = ${userId}
      RETURNING *
    `;

    if (result.length === 0) {
      return res.status(404).json({ message: 'Job not found' });
    }

    res.json(result[0]);
  } catch (error) {
    console.error('UPDATE JOB ERROR:', error);
    res.status(500).json({ message: 'Failed to update job' });
  }
});

/**
 * @swagger
 * /jobs/{id}:
 *   delete:
 *     summary: Delete a job application
 *     tags: [Jobs]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Job deleted successfully
 *       400:
 *         description: Invalid job ID
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Job not found
 */
app.delete('/jobs/:id', authenticateToken, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const userId = req.user.userId;

    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ message: 'Invalid job ID' });
    }

    const result = await sql`
      DELETE FROM jobs
      WHERE id = ${id} AND user_id = ${userId}
      RETURNING *
    `;

    if (result.length === 0) {
      return res.status(404).json({ message: 'Job not found' });
    }

    res.json({
      message: 'Job deleted successfully',
      deletedJob: result[0],
    });
  } catch (error) {
    console.error('DELETE JOB ERROR:', error);
    res.status(500).json({ message: 'Failed to delete job' });
  }
});

app.use((req, res) => {
  res.status(404).json({
    message: 'API endpoint not found',
  });
});

// START SERVER
if (require.main === module) {
  app.listen(3000, '0.0.0.0', () => {
    console.log('Server running on port 3000');
  });
}

module.exports = app;
