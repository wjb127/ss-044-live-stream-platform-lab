import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import type IORedis from "ioredis";
import { PrismaService } from "../prisma/prisma.service";
import { REDIS } from "../redis/redis.module";

@Injectable()
export class ChannelsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(REDIS) private readonly redis: IORedis,
  ) {}

  async list() {
    const channels = await this.prisma.channel.findMany({
      include: { streams: { where: { endedAt: null }, take: 1 } },
      orderBy: { createdAt: "asc" },
    });
    const viewers = channels.length
      ? await this.redis.mget(channels.map((c) => `viewers:${c.slug}`))
      : [];
    return channels.map((c, i) => ({
      slug: c.slug,
      title: c.title,
      description: c.description,
      live: c.streams.length > 0,
      viewers: Number(viewers[i] ?? 0),
    }));
  }

  async detail(slug: string) {
    const channel = await this.prisma.channel.findUnique({
      where: { slug },
      include: {
        streams: { where: { endedAt: null }, take: 1 },
        user: { select: { name: true } },
      },
    });
    if (!channel) throw new NotFoundException("채널 없음");
    return {
      slug: channel.slug,
      title: channel.title,
      description: channel.description,
      owner: channel.user.name,
      live: channel.streams.length > 0,
      viewers: Number((await this.redis.get(`viewers:${slug}`)) ?? 0),
    };
  }

  // TODO(Phase 2-6): Auth 붙으면 채널 소유자만 조회 가능하게
  async streamKey(slug: string) {
    const found = await this.prisma.streamKey.findFirst({
      where: { channel: { slug } },
    });
    if (!found) throw new NotFoundException("스트림키 없음");
    return {
      key: found.key,
      rtmpUrl: "rtmp://localhost:1935/live",
      obsStreamKey: `${slug}?key=${found.key}`,
    };
  }
}
