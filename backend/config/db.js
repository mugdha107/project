const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    // Fall back to local MongoDB if cloud connection fails
    let uri = process.env.MONGO_URI;
    const conn = await mongoose.connect(uri, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
      serverSelectionTimeoutMS: 5000,
      retryWrites: true,
    });
    
    console.log(`MongoDB Connected: ${conn.connection.host}`);

    // Handle connection errors after initial connection
    mongoose.connection.on('error', (err) => {
      console.error('MongoDB connection error:', err);
    });

    mongoose.connection.on('disconnected', () => {
      console.log('MongoDB disconnected. Attempting to reconnect...');
    });

    mongoose.connection.on('connected', () => {
      console.log('MongoDB reconnected successfully');
    });

  } catch (error) {
    console.error(`MongoDB connection error: ${error.message}`);
    // Fall back to local MongoDB
    try {
      const localUri = 'mongodb://localhost:27017/expense-splitter';
      const conn = await mongoose.connect(localUri, {
        useNewUrlParser: true,
        useUnifiedTopology: true,
      });
      console.log(`Connected to local MongoDB: ${conn.connection.host}`);
    } catch (localError) {
      console.error('Failed to connect to both cloud and local MongoDB');
      process.exit(1);
    }
  }
};

module.exports = connectDB;
