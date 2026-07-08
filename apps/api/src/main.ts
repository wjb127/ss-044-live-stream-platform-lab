import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  // 웹(3000)과 분리 — API는 4000
  await app.listen(process.env.PORT ?? 4000);
}
bootstrap();
