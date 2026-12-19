import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // CORS — already wide open, so your Cloudflare/Vercel frontend can call it
  app.enableCors({
    origin: '*',
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
  });

  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  // 👇 HEALTH CHECK: guarantee GET / returns 200 so DigitalOcean stops
  //    "Waiting for service". Placed before listen, intercepts ONLY the root.
  app.use((req, res, next) => {
    if (req.method === 'GET' && req.path === '/') {
      return res.status(200).send('ok');
    }
    next();
  });

  // 👇 PORT + BIND: must be 10000 and 0.0.0.0 to match DO's network settings
  const port = process.env.PORT || 10000;
  await app.listen(port, '0.0.0.0');
  console.log(`Application is running on port: ${port}`);
}

bootstrap();