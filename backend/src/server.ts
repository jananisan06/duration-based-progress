import dns from 'dns';
import mongoose from 'mongoose';
import { createApp } from './app';
import { env } from './config/env';
import { createRepository, MongoProgressRepository } from './repositories';

async function bootstrap(): Promise<void> {
  const repository = createRepository(env.dataSource);

  if (env.dataSource === 'mongodb') {
    if (
      !env.mongodbUri.startsWith('mongodb://') &&
      !env.mongodbUri.startsWith('mongodb+srv://')
    ) {
      console.error(
        'Invalid MONGODB_URI scheme: expected mongodb:// or mongodb+srv:// when DATA_SOURCE=mongodb.'
      );
      process.exit(1);
    }

    // On Windows hosts where Node's c-ares resolver sees only a loopback DNS stub (127.0.0.1/::1),
    // mongodb+srv:// SRV/TXT lookups fail with ECONNREFUSED unless public resolvers are supplied in-process.
    if (env.mongodbUri.startsWith('mongodb+srv://')) {
      const currentServers = dns.getServers();
      const onlyLoopback =
        currentServers.length > 0 &&
        currentServers.every((s) => s === '127.0.0.1' || s === '::1');
      if (onlyLoopback) {
        dns.setServers(['8.8.8.8', '1.1.1.1']);
      }
    }

    mongoose.connection.on('error', (err) => {
      const msg = err instanceof Error ? err.message : 'Unknown MongoDB error';
      console.error(`[MongoDB] Connection error: ${msg}`);
    });
    mongoose.connection.on('disconnected', () => {
      console.warn('[MongoDB] Connection lost (readyState=0). Requests will return 503 until reconnected.');
    });
    mongoose.connection.on('reconnected', () => {
      console.log(`[MongoDB] Reconnected to database "${mongoose.connection.name || env.mongodbDbName}".`);
    });

    try {
      await mongoose.connect(env.mongodbUri, {
        dbName: env.mongodbDbName,
        serverSelectionTimeoutMS: 10000,
        family: 4
      });
      console.log(
        `Connected to MongoDB database "${mongoose.connection.name || env.mongodbDbName}" (DATA_SOURCE=mongodb).`
      );

      if (repository instanceof MongoProgressRepository) {
        await repository.ensureSeeded();
      }
    } catch (error) {
      const safeMessage = error instanceof Error ? error.message : 'Unknown connection error';
      console.error(
        `Failed to connect to MongoDB database "${env.mongodbDbName}": ${safeMessage}. Refusing to fall back to mock data.`
      );
      process.exit(1);
    }
  } else {
    console.log('Running in isolated MOCK repository mode (DATA_SOURCE=mock).');
  }

  const app = createApp({ repository });

  const server = app.listen(env.port, () => {
    console.log(
      `duration-based-progress backend listening on http://localhost:${env.port}`
    );
  });

  const shutdown = async (signal: string): Promise<void> => {
    console.log(`Received ${signal}, shutting down gracefully...`);
    server.close(async () => {
      if (env.dataSource === 'mongodb' && mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
      }
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

void bootstrap();
