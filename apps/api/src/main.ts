import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // CORS — wide open so Cloudflare/Vercel can call it
  app.enableCors({
    origin: '*',
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
  });

  // DTO validation in production
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  // 👇 HEALTH CHECK: GET / returns 200 so DigitalOcean stops "Waiting for service"
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.method === 'GET' && req.path === '/') {
      return res.status(200).send('ok');
    }
    next();
  });

  // 👇 PORT + BIND: 10000 + 0.0.0.0 to match DO's network settings
  const port = process.env.PORT || 10000;
  await app.listen(port, '0.0.0.0');
  console.log(`Application is running on port: ${port}`);
}

bootstrap();