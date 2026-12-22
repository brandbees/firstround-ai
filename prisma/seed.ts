import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is not set");
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

async function main() {
  const email = process.env.SEED_EMAIL?.toLowerCase();
  const password = process.env.SEED_PASSWORD;
  if (!email || !password) {
    throw new Error("SEED_EMAIL and SEED_PASSWORD must be set to seed");
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const user = await prisma.user.upsert({
    where: { email },
    update: { passwordHash, name: "Awais" },
    create: { email, name: "Awais", passwordHash },
  });

  const role = await prisma.role.upsert({
    where: { slug: "brandbees-head-of-sales" },
    update: {},
    create: {
      ownerId: user.id,
      title: "Head of Sales / Outbound Sales Closer",
      workMode: "remote",
      location: "Pakistan",
      slug: "brandbees-head-of-sales",
      status: "open",
    },
  });

  await prisma.idealProfile.upsert({
    where: { roleId: role.id },
    update: {},
    create: {
      roleId: role.id,
      mustHavesJson: [
        "Outbound B2B closing experience",
        "Comfortable with UK client conversations",
        "Can run discovery and handle price pushback",
      ],
      redFlagsJson: [
        "Upwork or Fiverr-only bidding",
        "Junior tenure",
        "Agency founder presenting as a closer",
        "Pay expectation outside band",
      ],
      rubricJson: { scale: 100 },
      interviewScriptJson: {
        questions: [
          "Walk me through a recent outbound deal you closed.",
          "How do you handle a UK client who says the price is too high?",
        ],
        rolePlay: "UK client says: your price is too high.",
      },
    },
  });

  await prisma.compBenchmark.upsert({
    where: { roleId: role.id },
    update: {},
    create: {
      roleId: role.id,
      currency: "PKR",
      commissionNotes: "Estimate only. Confirm band with Hassan before any offer.",
      perksJson: [],
      sourcesJson: ["AI estimate placeholder until Day 2 builder"],
      isEstimate: true,
    },
  });
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
