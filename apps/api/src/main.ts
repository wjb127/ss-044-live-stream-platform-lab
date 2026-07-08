import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  // 로컬 랩: 프론트(3000) 등 교차 출처 허용
  app.enableCors({ origin: true });
  // 웹(3000)과 분리 — API는 4000
  await app.listen(process.env.PORT ?? 4000);
}
bootstrap();
