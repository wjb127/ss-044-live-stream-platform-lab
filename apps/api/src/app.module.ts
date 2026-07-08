import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { AppController } from "./app.controller";
import { AppService } from "./app.service";
import { ChannelsModule } from "./channels/channels.module";
import { ChatModule } from "./chat/chat.module";
import { MediamtxModule } from "./mediamtx/mediamtx.module";
import { PrismaModule } from "./prisma/prisma.module";
import { RedisModule } from "./redis/redis.module";
import { TranscodeModule } from "./transcode/transcode.module";
import { VideosModule } from "./videos/videos.module";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    RedisModule,
    TranscodeModule,
    MediamtxModule,
    ChannelsModule,
    ChatModule,
    VideosModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
