import { Controller, Get, Param } from "@nestjs/common";
import { ChannelsService } from "./channels.service";

@Controller("channels")
export class ChannelsController {
  constructor(private readonly channels: ChannelsService) {}

  @Get()
  list() {
    return this.channels.list();
  }

  @Get(":slug")
  detail(@Param("slug") slug: string) {
    return this.channels.detail(slug);
  }

  @Get(":slug/key")
  streamKey(@Param("slug") slug: string) {
    return this.channels.streamKey(slug);
  }
}
