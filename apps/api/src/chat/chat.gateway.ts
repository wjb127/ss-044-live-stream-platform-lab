import { Inject } from "@nestjs/common";
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from "@nestjs/websockets";
import type IORedis from "ioredis";
import type { Server, Socket } from "socket.io";
import { REDIS } from "../redis/redis.module";

// 채널별 룸 채팅 + 실시간 시청자수 (Redis 카운터)
@WebSocketGateway({ namespace: "/chat", cors: { origin: true } })
export class ChatGateway implements OnGatewayDisconnect {
  @WebSocketServer() server!: Server;

  constructor(@Inject(REDIS) private readonly redis: IORedis) {}

  @SubscribeMessage("join")
  async onJoin(
    @ConnectedSocket() socket: Socket,
    @MessageBody() data: { channel?: string; nickname?: string },
  ) {
    const channel = String(data?.channel ?? "").trim();
    if (!/^[\w-]+$/.test(channel)) return;

    socket.data.channel = channel;
    socket.data.nickname = String(data?.nickname ?? "익명").slice(0, 20);
    await socket.join(`ch:${channel}`);

    const viewers = await this.redis.incr(`viewers:${channel}`);
    this.server.to(`ch:${channel}`).emit("viewers", viewers);
  }

  @SubscribeMessage("chat")
  async onChat(
    @ConnectedSocket() socket: Socket,
    @MessageBody() data: { message?: string },
  ) {
    const channel = socket.data.channel as string | undefined;
    if (!channel) return;

    // rate limit: 소켓당 5초에 5건
    const rlKey = `rl:chat:${socket.id}`;
    const count = await this.redis.incr(rlKey);
    if (count === 1) await this.redis.expire(rlKey, 5);
    if (count > 5) {
      socket.emit("system", "도배 방지: 잠시 후 다시 보내주세요");
      return;
    }

    const message = String(data?.message ?? "")
      .trim()
      .slice(0, 200);
    if (!message) return;

    this.server.to(`ch:${channel}`).emit("chat", {
      nickname: socket.data.nickname,
      message,
      at: Date.now(),
    });
  }

  async handleDisconnect(socket: Socket) {
    const channel = socket.data.channel as string | undefined;
    if (!channel) return;

    const viewers = await this.redis.decr(`viewers:${channel}`);
    if (viewers < 0) {
      // 음수 방어 (서버 재시작 등으로 카운터 어긋난 경우)
      await this.redis.set(`viewers:${channel}`, 0);
    }
    this.server.to(`ch:${channel}`).emit("viewers", Math.max(0, viewers));
  }
}
