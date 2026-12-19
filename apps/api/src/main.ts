import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  
  // 👇 BULLETPROOF CORS CONFIGURATION FOR DEPLOYMENT 👇
  app.enableCors({
    origin: '*', // Allows your Vercel/Cloudflare frontend to talk to this backend
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
  });

  // Keeps your DTO validation working perfectly in production
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  // ⚠️ CRITICAL FOR DIGITALOCEAN: 
  // 1. Force port 10000 (matches your DO settings)
  // 2. Bind to '0.0.0.0' so the container is reachable
  const port = process.env.PORT || 10000;
  await app.listen(port, '0.0.0.0');
  console.log(`Application is running on port: ${port}`);
}

bootstrap();