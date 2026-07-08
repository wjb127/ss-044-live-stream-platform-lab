import { Module } from "@nestjs/common";
import { VideosModule } from "../videos/videos.module";
import { MediamtxController } from "./mediamtx.controller";

@Module({
  imports: [VideosModule],
  controllers: [MediamtxController],
})
export class MediamtxModule {}
