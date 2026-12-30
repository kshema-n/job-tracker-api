# Job Tracker API

A RESTful backend application for managing job applications, built using Node.js, Express.js and PostgreSQL.

## Live Demo

- **API:** https://job-tracker-api-jc5e.onrender.com
- **API Documentation:** https://job-tracker-api-jc5e.onrender.com/api-docs

## Tech Stack

- Node.js
- Express.js
- PostgreSQL (Neon)
- JWT Authentication
- bcryptjs
- Swagger / OpenAPI
- Jest and Supertest
- Render

## Features

- User registration and login
- Password hashing using bcrypt
- JWT-based authentication
- Create, read, update and delete job applications
- Search jobs by company name
- Pagination
- User-specific job data
- Input validation and error handling
- Interactive API documentation
- Automated API tests

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | `/register` | Register a user |
| POST | `/login` | Authenticate a user |
| GET | `/jobs` | Get all user jobs |
| POST | `/jobs` | Create a job |
| GET | `/jobs/:id` | Get a specific job |
| PUT | `/jobs/:id` | Update job status |
| DELETE | `/jobs/:id` | Delete a job |
| GET | `/jobs/search` | Search jobs |
| GET | `/jobs/page` | Get paginated jobs |

Protected endpoints require a JWT bearer token.

## Local Setup

1. Clone the repository.
2. Install dependencies:

   ```bash
   npm install
   ```

3. Create a `.env` file:

   ```env
   DATABASE_URL=your_neon_database_url
   JWT_SECRET=your_jwt_secret
   ```

4. Set up the database using `schema.sql`.
5. Start the application:

   ```bash
   node index.js
   ```

## Running Tests

```bash
npx jest
```

The project includes 38 automated tests covering API functionality, authentication, validation and error handling.

## Deployment

Deployed using Render with Neon PostgreSQL as the database provider.
