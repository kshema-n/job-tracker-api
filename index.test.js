require('dotenv').config();
const request = require('supertest');
const app = require('./index');
const jwt = require('jsonwebtoken');
const sql = require('./db');

describe('Job Tracker API', () => {
  test('Health check should return 200', async () => {
    const response = await request(app).get('/');

    expect(response.status).toBe(200);
    expect(response.body.message).toBe('Job Tracker API is running');
  });

  //-ve scenarios
  //Tests with invalid or no token for POST and GET jobs
  test('GET /jobs without token should return 401', async () => {
    const response = await request(app).get('/jobs');

    expect(response.status).toBe(401);
    expect(response.body.message).toBe('Access token required');
  });

  test('GET /jobs with invalid token should return 403', async () => {
    const response = await request(app)
      .get('/jobs')
      .set('Authorization', 'Bearer invalidtoken');

    expect(response.status).toBe(403);
    expect(response.body.message).toBe('Invalid or expired token');
  });

  test('POST /jobs with empty company should return 400', async () => {
    const response = await request(app).post('/jobs').send({
      company: '',
      role: 'SDE2',
      status: 'Applied',
    });

    expect(response.status).toBe(401);
  });

  test('POST /jobs with invalid status should return 400', async () => {
    const response = await request(app)
      .post('/jobs')
      .set('Authorization', 'Bearer invalidtoken')
      .send({
        company: 'Google',
        role: 'SDE2',
        status: 'Pending',
      });

    expect(response.status).toBe(403);
  });

  //Tests with valid token for POST jobs
  test('POST /jobs with invalid status should return 400', async () => {
    const token = jwt.sign({ userId: 2 }, process.env.JWT_SECRET);

    const response = await request(app)
      .post('/jobs')
      .set('Authorization', `Bearer ${token}`)
      .send({
        company: 'Google',
        role: 'SDE2',
        status: 'Pending',
      });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe('Invalid status');
  });

  //invalid ID
  test('GET /jobs/abc should return 400 for invalid ID', async () => {
    const token = jwt.sign({ userId: 2 }, process.env.JWT_SECRET);

    const response = await request(app)
      .get('/jobs/abc')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(400);
    expect(response.body.message).toBe('Invalid job ID');
  });

  //search company required
  test('GET /jobs/search without company should return 400', async () => {
    const token = jwt.sign({ userId: 2 }, process.env.JWT_SECRET);

    const response = await request(app)
      .get('/jobs/search')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(400);
    expect(response.body.message).toBe('Company query is required');
  });

  //page invalid page/limit
  test('GET /jobs/page with invalid limit should return 400', async () => {
    const token = jwt.sign({ userId: 2 }, process.env.JWT_SECRET);

    const response = await request(app)
      .get('/jobs/page?limit=100')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(400);
    expect(response.body.message).toBe('Invalid page or limit');
  });

  //invalid JSON
  test('POST /jobs with malformed JSON should return 400', async () => {
    const token = jwt.sign({ userId: 2 }, process.env.JWT_SECRET);

    const response = await request(app)
      .post('/jobs')
      .set('Authorization', `Bearer ${token}`)
      .set('Content-Type', 'application/json')
      .send('{"company": "Google", "role":');

    expect(response.status).toBe(400);
    expect(response.body.message).toBe('Invalid JSON format');
  });

  //unknow routes
  test('Unknown route should return 404', async () => {
    const response = await request(app).get('/unknown');

    expect(response.status).toBe(404);
    expect(response.body.message).toBe('API endpoint not found');
  });

  //+ve scenarios
  //all API's
  test('POST /jobs should create a job successfully', async () => {
    const token = jwt.sign({ userId: 2 }, process.env.JWT_SECRET);
    let jobId;

    try {
      const response = await request(app)
        .post('/jobs')
        .set('Authorization', `Bearer ${token}`)
        .send({
          company: 'Test Company',
          role: 'Backend Developer',
          status: 'Applied',
        });

      jobId = response.body.id;

      expect(response.status).toBe(201);
      expect(response.body.company).toBe('Test Company');
      expect(response.body.role).toBe('Backend Developer');
    } finally {
      if (jobId) {
        await sql`DELETE FROM jobs WHERE id = ${jobId}`;
      }
    }
  });

  test('GET /jobs should return jobs for authenticated user', async () => {
    const token = jwt.sign({ userId: 2 }, process.env.JWT_SECRET);

    const createResponse = await request(app)
      .post('/jobs')
      .set('Authorization', `Bearer ${token}`)
      .send({
        company: 'Delete Test Company',
        role: 'Test Engineer',
        status: 'Applied',
      });

    expect(createResponse.status).toBe(201);

    const jobId = createResponse.body.id;

    try {
      const response = await request(app)
        .get('/jobs')
        .set('Authorization', `Bearer ${token}`);

      expect(response.status).toBe(200);
      expect(Array.isArray(response.body)).toBe(true);
      expect(response.body.some((job) => job.id === jobId)).toBe(true);
      expect(response.body.some((job) => job.user_id !== 2)).toBe(false);
    } finally {
      await sql`DELETE FROM jobs WHERE id = ${jobId}`;
    }
  });

  test('PUT /jobs/:id should update job status', async () => {
    const token = jwt.sign({ userId: 2 }, process.env.JWT_SECRET);

    const createResponse = await request(app)
      .post('/jobs')
      .set('Authorization', `Bearer ${token}`)
      .send({
        company: 'Delete Test Company',
        role: 'Test Engineer',
        status: 'Applied',
      });

    expect(createResponse.status).toBe(201);

    const jobId = createResponse.body.id;

    try {
      const response = await request(app)
        .put(`/jobs/${jobId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ status: 'Interview' });

      expect(response.status).toBe(200);
      expect(response.body.status).toBe('Interview');
      expect(response.body.user_id).toBe(2);
    } finally {
      await sql`DELETE FROM jobs WHERE id = ${jobId}`;
    }
  });

  test('PUT /jobs/:id should reject an invalid status', async () => {
    const token = jwt.sign({ userId: 2 }, process.env.JWT_SECRET);

    const createResponse = await request(app)
      .post('/jobs')
      .set('Authorization', `Bearer ${token}`)
      .send({
        company: 'Invalid Status Test',
        role: 'Developer',
        status: 'Applied',
      });

    const jobId = createResponse.body.id;

    try {
      const response = await request(app)
        .put(`/jobs/${jobId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ status: 'Pending' });

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('Invalid status');
    } finally {
      await sql`DELETE FROM jobs WHERE id = ${jobId}`;
    }
  });

  test('PUT /jobs/:id should reject missing status', async () => {
    const token = jwt.sign({ userId: 2 }, process.env.JWT_SECRET);

    const createResponse = await request(app)
      .post('/jobs')
      .set('Authorization', `Bearer ${token}`)
      .send({
        company: 'Missing Status Test',
        role: 'Developer',
        status: 'Applied',
      });

    const jobId = createResponse.body.id;

    try {
      const response = await request(app)
        .put(`/jobs/${jobId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({});

      expect(response.status).toBe(400);
    } finally {
      await sql`DELETE FROM jobs WHERE id = ${jobId}`;
    }
  });

  test('PUT /jobs/abc should reject an invalid job ID', async () => {
    const token = jwt.sign({ userId: 2 }, process.env.JWT_SECRET);

    const response = await request(app)
      .put('/jobs/abc')
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'Interview' });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe('Invalid job ID');
  });

  test('PUT /jobs/:id should return 404 for a non-existent job', async () => {
    const token = jwt.sign({ userId: 2 }, process.env.JWT_SECRET);
    const jobId = 999999999;

    const response = await request(app)
      .put(`/jobs/${jobId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'Interview' });

    expect(response.status).toBe(404);
  });

  test('DELETE /jobs/:id should delete a job', async () => {
    const token = jwt.sign({ userId: 2 }, process.env.JWT_SECRET);
    let jobId;

    try {
      const createResponse = await request(app)
        .post('/jobs')
        .set('Authorization', `Bearer ${token}`)
        .send({
          company: 'Delete Test Company',
          role: 'Test Engineer',
          status: 'Applied',
        });

      expect(createResponse.status).toBe(201);

      jobId = createResponse.body.id;

      const deleteResponse = await request(app)
        .delete(`/jobs/${jobId}`)
        .set('Authorization', `Bearer ${token}`);

      expect(deleteResponse.status).toBe(200);
      expect(deleteResponse.body.message).toBe('Job deleted successfully');

      const getResponse = await request(app)
        .get(`/jobs/${jobId}`)
        .set('Authorization', `Bearer ${token}`);

      expect(getResponse.status).toBe(404);
    } finally {
      if (jobId) {
        await sql`DELETE FROM jobs WHERE id = ${jobId}`;
      }
    }
  });

  test('GET /jobs/search should return matching jobs', async () => {
    const token = jwt.sign({ userId: 2 }, process.env.JWT_SECRET);
    let jobId;

    try {
      const createResponse = await request(app)
        .post('/jobs')
        .set('Authorization', `Bearer ${token}`)
        .send({
          company: 'SearchTestGoogle',
          role: 'Backend Developer',
          status: 'Applied',
        });

      expect(createResponse.status).toBe(201);
      jobId = createResponse.body.id;

      const response = await request(app)
        .get('/jobs/search?company=SearchTestGoogle')
        .set('Authorization', `Bearer ${token}`);

      expect(response.status).toBe(200);
      expect(response.body.some((job) => job.id === jobId)).toBe(true);
      expect(response.body[0].company).toBe('SearchTestGoogle');
    } finally {
      if (jobId) {
        await sql`DELETE FROM jobs WHERE id = ${jobId}`;
      }
    }
  });

  test('GET /jobs/page should return paginated jobs', async () => {
    const token = jwt.sign({ userId: 2 }, process.env.JWT_SECRET);

    const response = await request(app)
      .get('/jobs/page?page=1&limit=5')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.page).toBe(1);
    expect(response.body.limit).toBe(5);
    expect(response.body.jobs.length).toBeLessThanOrEqual(5);
    expect(response.body).toHaveProperty('totalJobs');
    expect(response.body).toHaveProperty('totalPages');
  });

  //test user isolation
  test('User should not access another users job', async () => {
    const tokenUser2 = jwt.sign({ userId: 2 }, process.env.JWT_SECRET);
    const tokenUser1 = jwt.sign({ userId: 1 }, process.env.JWT_SECRET);
    let jobId;

    try {
      const createResponse = await request(app)
        .post('/jobs')
        .set('Authorization', `Bearer ${tokenUser2}`)
        .send({
          company: 'Private Test Company',
          role: 'Developer',
          status: 'Applied',
        });

      expect(createResponse.status).toBe(201);
      jobId = createResponse.body.id;

      const response = await request(app)
        .get(`/jobs/${jobId}`)
        .set('Authorization', `Bearer ${tokenUser1}`);

      expect(response.status).toBe(404);
    } finally {
      if (jobId) {
        await sql`DELETE FROM jobs WHERE id = ${jobId}`;
      }
    }
  });

  test('User should not update another users job', async () => {
    const tokenUser2 = jwt.sign({ userId: 2 }, process.env.JWT_SECRET);
    const tokenUser1 = jwt.sign({ userId: 1 }, process.env.JWT_SECRET);
    let jobId;

    try {
      const createResponse = await request(app)
        .post('/jobs')
        .set('Authorization', `Bearer ${tokenUser2}`)
        .send({
          company: 'Private Update Test',
          role: 'Developer',
          status: 'Applied',
        });

      expect(createResponse.status).toBe(201);
      jobId = createResponse.body.id;

      const response = await request(app)
        .put(`/jobs/${jobId}`)
        .set('Authorization', `Bearer ${tokenUser1}`)
        .send({ status: 'Interview' });

      expect(response.status).toBe(404);
    } finally {
      if (jobId) {
        await sql`DELETE FROM jobs WHERE id = ${jobId}`;
      }
    }
  });

  //registration
  test('POST /register should register a new user successfully', async () => {
    const email = `test${Date.now()}@example.com`;

    try {
      const response = await request(app).post('/register').send({
        name: 'Test User',
        email,
        password: 'TestPass@123',
      });

      expect(response.status).toBe(201);
      expect(response.body.message).toBe('User registered successfully');
      expect(response.body.user.email).toBe(email);
      expect(response.body.user).not.toHaveProperty('password');
    } finally {
      await sql`DELETE FROM users WHERE email = ${email}`;
    }
  });

  //login with valid credentials
  test('POST /login should login successfully with valid credentials', async () => {
    const email = `logintest${Date.now()}@example.com`;
    const password = 'TestPass@123';

    try {
      await request(app).post('/register').send({
        name: 'Login Test User',
        email,
        password,
      });

      const response = await request(app)
        .post('/login')
        .send({ email, password });

      expect(response.status).toBe(200);
      expect(response.body.message).toBe('Login Successful');
      expect(response.body.token).toBeDefined();
    } finally {
      await sql`DELETE FROM users WHERE email = ${email}`;
    }
  });

  //login with incorrect pwd
  test('POST /login should reject an incorrect password', async () => {
    const email = `wrongpass${Date.now()}@example.com`;
    const password = 'TestPass@123';

    try {
      await request(app).post('/register').send({
        name: 'Login Test User',
        email,
        password,
      });

      const response = await request(app).post('/login').send({
        email,
        password: 'WrongPassword@123',
      });

      expect(response.status).toBe(401);
      expect(response.body.message).toBe('Invalid email or password');
    } finally {
      await sql`DELETE FROM users WHERE email = ${email}`;
    }
  });

  //login with required fields missing
  test('POST /login should reject missing credentials', async () => {
    const response = await request(app).post('/login').send({
      email: 'test@example.com',
    });

    expect(response.status).toBe(400);
  });

  //register with already existing email
  test('POST /register should reject duplicate email', async () => {
    const email = `duplicate${Date.now()}@example.com`;

    try {
      await request(app).post('/register').send({
        name: 'First User',
        email,
        password: 'TestPass@123',
      });

      const response = await request(app).post('/register').send({
        name: 'Second User',
        email,
        password: 'TestPass@123',
      });

      expect(response.status).toBe(409);
      expect(response.body.message).toBe('Email already registered');
    } finally {
      await sql`DELETE FROM users WHERE email = ${email}`;
    }
  });

  //register with pwd shorter than 8 char
  test('POST /register should reject a short password', async () => {
    const response = await request(app)
      .post('/register')
      .send({
        name: 'Test User',
        email: `shortpass${Date.now()}@example.com`,
        password: '12345',
      });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe(
      'Password must be at least 8 characters'
    );
  });

  //register with missing fields
  test('POST /register should reject missing fields', async () => {
    const response = await request(app).post('/register').send({
      name: 'Test User',
      email: 'missingpassword@example.com',
    });

    expect(response.status).toBe(400);
  });

  //register with invalid email format
  test('POST /register should reject invalid email format', async () => {
    const response = await request(app).post('/register').send({
      name: 'Test User',
      email: 'invalid-email',
      password: 'TestPass@123',
    });

    expect(response.status).toBe(400);
  });

  test('DELETE /jobs/abc should reject an invalid job ID', async () => {
    const token = jwt.sign({ userId: 2 }, process.env.JWT_SECRET);

    const response = await request(app)
      .delete('/jobs/abc')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(400);
    expect(response.body.message).toBe('Invalid job ID');
  });

  test('DELETE /jobs/:id should return 404 for a non-existent job', async () => {
    const token = jwt.sign({ userId: 2 }, process.env.JWT_SECRET);
    const jobId = 999999999;

    const response = await request(app)
      .delete(`/jobs/${jobId}`)
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(404);
  });

  test('GET /jobs/:id should return 404 for a non-existent job', async () => {
    const token = jwt.sign({ userId: 2 }, process.env.JWT_SECRET);
    const jobId = 999999999;

    const response = await request(app)
      .get(`/jobs/${jobId}`)
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(404);
  });

  test('GET /jobs/search should return empty array when no company matches', async () => {
    const token = jwt.sign({ userId: 2 }, process.env.JWT_SECRET);

    const response = await request(app)
      .get('/jobs/search?company=NoSuchCompanyXYZ123')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual([]);
  });

  test('GET /jobs/page should reject an invalid page number', async () => {
    const token = jwt.sign({ userId: 2 }, process.env.JWT_SECRET);

    const response = await request(app)
      .get('/jobs/page?page=0')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(400);
  });

  test('POST /register should reject missing name', async () => {
    const response = await request(app).post('/register').send({
      email: 'missingname@example.com',
      password: 'Test@12345',
    });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe('Name, email and password are required');
  });

  test('POST /login should reject an unregistered email', async () => {
    const response = await request(app).post('/login').send({
      email: 'unknownuser999@example.com',
      password: 'Test@12345',
    });

    expect(response.status).toBe(401);
    expect(response.body.message).toBe('Invalid email or password');
  });
});
