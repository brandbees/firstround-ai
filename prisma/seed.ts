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

const brandBeesPack = {
  jdJson: {
    need: "Head of Sales / Outbound Sales Closer for BrandBees, remote from Pakistan, UK clients",
    duties: [
      "Source and close outbound B2B work with UK clients",
      "Run discovery and closing calls from first conversation to signed work",
      "Handle price pushback without collapsing straight to a discount",
      "Keep a clear pipeline and hand closed work to delivery",
    ],
    stack: ["CRM", "Email and call tools", "Proposal and contract templates"],
    experience: "Has personally closed outbound B2B deals, not only inbound or marketplace bids.",
    notesForReview: "BrandBees Head of Sales is the first seed pack. Review before using it on a live hire.",
    market: "Pakistan remote, UK clients",
  },
  mustHavesJson: [
    "Outbound B2B closing experience, owning deals from first conversation to signed work",
    "Comfortable running discovery and closing calls with UK clients",
    "Can handle price pushback without collapsing straight to a discount",
    "Clear spoken English for live client conversations",
  ],
  redFlagsJson: [
    "Upwork or Fiverr-only bidding, with no outbound closing record",
    "Junior tenure with no evidence of personally closed deals",
    "Agency founder presenting as a closer",
    "Pay expectation outside the stated band",
  ],
  rubricJson: {
    scale: 100,
    experienceSignals: [
      "Names a recent outbound deal, their role, deal size, and how it closed",
      "Explains how they qualify budget, authority, need, and timing",
      "Shows a calm response to a UK client saying the price is too high",
    ],
    categories: [
      {
        name: "Outbound closing",
        weight: 30,
        whatGoodLooksLike: "Has personally sourced and closed B2B deals, not only inbound or marketplace bids.",
      },
      {
        name: "Discovery and qualification",
        weight: 25,
        whatGoodLooksLike: "Asks before pitching, and can separate a real opportunity from a polite no.",
      },
      {
        name: "UK client conversation",
        weight: 25,
        whatGoodLooksLike: "Clear English, calm pace, and can hold a price objection without rushing.",
      },
      {
        name: "Pay and availability",
        weight: 20,
        whatGoodLooksLike: "Expectation sits inside the estimate band, and they can work the required hours.",
      },
    ],
  },
  interviewScriptJson: {
    questions: [
      {
        prompt: "Walk me through a recent outbound B2B deal you personally closed.",
        expectedAnswer:
          "Names the buyer, their own role, deal size, and how they moved from first contact to a signed close.",
      },
      {
        prompt: "How do you decide a prospect is worth a second conversation?",
        expectedAnswer:
          "Checks budget, authority, need, and timing before booking more time.",
      },
      {
        prompt: "Tell me about a UK or overseas client you worked with. What was hard about that conversation?",
        expectedAnswer:
          "Gives a real overseas conversation, what was difficult, and how they kept it clear and calm.",
      },
      {
        prompt: "How do you handle a buyer who says the price is too high?",
        expectedAnswer:
          "Asks what sits behind the objection, restates value, and does not jump straight to a discount.",
      },
      {
        prompt: "What monthly base and commission range are you targeting, and when can you start?",
        expectedAnswer:
          "States a number inside the estimate band, commission expectation, notice period, and UK-overlap hours.",
      },
    ],
    rolePlay:
      "Two-minute live scenario: you are on a first call with a UK client. They say the price is too high and they already have a provider. Run discovery, then respond.",
    payAvailabilityCheck:
      "Confirm monthly base expectation against the estimate band, commission expectation, notice period, and hours that overlap UK time.",
  },
};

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
    update: {
      ownerId: user.id,
      title: "Head of Sales / Outbound Sales Closer",
      workMode: "remote",
      location: "Pakistan",
      status: "open",
    },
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
    update: brandBeesPack,
    create: {
      roleId: role.id,
      ...brandBeesPack,
    },
  });

  await prisma.compBenchmark.upsert({
    where: { roleId: role.id },
    update: {
      baseMin: 150000,
      baseMax: 300000,
      currency: "PKR",
      commissionNotes:
        "AI estimate. Commission is expected on closed revenue; confirm rate, quota, and payout timing with Hassan before any offer.",
      perksJson: [
        "Remote work from Pakistan",
        "Commission on closed deals, once the structure is confirmed",
      ],
      sourcesJson: ["AI estimate. Not licensed market data."],
      isEstimate: true,
    },
    create: {
      roleId: role.id,
      baseMin: 150000,
      baseMax: 300000,
      currency: "PKR",
      commissionNotes:
        "AI estimate. Commission is expected on closed revenue; confirm rate, quota, and payout timing with Hassan before any offer.",
      perksJson: [
        "Remote work from Pakistan",
        "Commission on closed deals, once the structure is confirmed",
      ],
      sourcesJson: ["AI estimate. Not licensed market data."],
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
