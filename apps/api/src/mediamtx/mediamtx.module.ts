import { Module } from "@nestjs/common";
import { MediamtxController } from "./mediamtx.controller";

@Module({
  controllers: [MediamtxController],
})
export class MediamtxModule {}
