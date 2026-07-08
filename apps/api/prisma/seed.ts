import "dotenv/config";
import { randomBytes } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

// 데모 시드 — 로컬 테스트용 유저/채널/스트림키 1세트
// (Auth 붙기 전까지 이 채널로 송출·시청 E2E)

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

async function main() {
  const user = await prisma.user.upsert({
    where: { email: "demo@ss044.local" },
    update: {},
    create: { email: "demo@ss044.local", name: "데모 스트리머" },
  });

  const channel = await prisma.channel.upsert({
    where: { slug: "demo" },
    update: {},
    create: {
      slug: "demo",
      title: "데모 채널",
      description: "로컬 랩 테스트용 채널",
      userId: user.id,
    },
  });

  const key = process.env.SEED_STREAM_KEY ?? randomBytes(12).toString("hex");
  const streamKey = await prisma.streamKey.upsert({
    where: { channelId: channel.id },
    update: {},
    create: { channelId: channel.id, key },
  });

  console.log(`시드 완료 — 채널: ${channel.slug} / 스트림키: ${streamKey.key}`);
  console.log(
    `OBS: rtmp://localhost:1935/live 스트림키: ${channel.slug}?key=${streamKey.key}`,
  );
}

main().finally(() => prisma.$disconnect());
