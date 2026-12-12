const mongoose = require('mongoose');

async function connectDB() {
  const mongoUri = process.env.MONGODB_URI;

  if (!mongoUri) {
    throw new Error('MONGODB_URI is missing. Add it to server/.env.');
  }

  await mongoose.connect(mongoUri);
  console.log('MongoDB connected successfully.');
}

module.exports = connectDB;
