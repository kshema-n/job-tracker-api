require('dotenv').config();

const sql = require('./db');

async function testConnection() {
  try {
    console.log('Testing Neon connection...');

    const result = await sql`SELECT NOW()`;

    console.log('Database connected successfully!');
    console.log('Database time:', result[0].now);
  } catch (error) {
    console.error('Database connection failed:', error.message);
  }
}

testConnection();
