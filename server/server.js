const path = require('path');

require('dotenv').config({ path: path.join(__dirname, '.env') });

const express = require('express');
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const Fix = require('./models/Fix');
const Comment = require('./models/Comment');
const authRoutes = require('./routes/authRoutes');
const fixRoutes = require('./routes/fixRoutes');
const statsRoutes = require('./routes/statsRoutes');
const errorHandler = require('./middleware/errorHandler');

const app = express();
const port = process.env.PORT || 5000;

app.use(express.json());

app.get('/api/health', (req, res) => {
  const databaseConnected = mongoose.connection.readyState === 1;

  res.status(databaseConnected ? 200 : 503).json({
    success: databaseConnected,
    data: {
      status: databaseConnected ? 'ok' : 'unavailable',
      database: databaseConnected ? 'connected' : 'disconnected',
    },
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/fixes', fixRoutes);
app.use('/api/stats', statsRoutes);
app.use(errorHandler);

function startServer() {
  app.listen(port, () => {
    console.log(`FixVault server listening on port ${port}.`);

    connectDB()
      .then(() => Promise.all([Fix.createIndexes(), Comment.createIndexes()]))
      .catch((error) => {
        console.error(`MongoDB connection failed: ${error.message}`);
      });
  });
}

if (require.main === module) {
  startServer();
}

module.exports = app;
