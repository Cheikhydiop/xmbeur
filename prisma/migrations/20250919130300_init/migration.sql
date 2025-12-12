-- CreateEnum
CREATE TYPE "public"."UserRole" AS ENUM ('BETTOR', 'ADMIN');

-- CreateEnum
CREATE TYPE "public"."BetStatus" AS ENUM ('PENDING', 'ACCEPTED', 'CANCELLED', 'POSTPONED');

-- CreateEnum
CREATE TYPE "public"."TransactionType" AS ENUM ('TOKEN_PURCHASE', 'WITHDRAWAL', 'BET_WIN', 'COMMISSION', 'REFUND');

-- CreateEnum
CREATE TYPE "public"."TransactionStatus" AS ENUM ('PENDING', 'CONFIRMED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "public"."MobileMoneyProvider" AS ENUM ('WAVE', 'ORANGE_MONEY');

-- CreateEnum
CREATE TYPE "public"."NotificationType" AS ENUM ('BET_ACCEPTED', 'NEW_TAGGED_BET', 'WIN_CREDITED', 'FIGHT_FINISHED', 'PAYMENT_CONFIRMED', 'WITHDRAWAL_CONFIRMED');

-- CreateEnum
CREATE TYPE "public"."FightStatus" AS ENUM ('SCHEDULED', 'ONGOING', 'FINISHED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "public"."Winner" AS ENUM ('A', 'B', 'DRAW');

-- CreateEnum
CREATE TYPE "public"."FighterChoice" AS ENUM ('A', 'B');

-- CreateEnum
CREATE TYPE "public"."CommissionType" AS ENUM ('BET', 'WITHDRAWAL');

-- CreateTable
CREATE TABLE "public"."users" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "role" "public"."UserRole" NOT NULL DEFAULT 'BETTOR',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastLogin" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."portefeuilles" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "balance" BIGINT NOT NULL DEFAULT 0,
    "lockedBalance" BIGINT NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "portefeuilles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."combattants" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nickname" TEXT,
    "stable" TEXT,
    "birthDate" TIMESTAMP(3),
    "nationality" TEXT NOT NULL DEFAULT 'Senegal',
    "weight" DOUBLE PRECISION,
    "height" DOUBLE PRECISION,
    "wins" INTEGER NOT NULL DEFAULT 0,
    "losses" INTEGER NOT NULL DEFAULT 0,
    "draws" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "combattants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."combats" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "location" TEXT NOT NULL,
    "scheduledAt" TIMESTAMP(3) NOT NULL,
    "status" "public"."FightStatus" NOT NULL DEFAULT 'SCHEDULED',
    "popularity" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "fighterAId" TEXT NOT NULL,
    "fighterBId" TEXT NOT NULL,

    CONSTRAINT "combats_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."resultats_combats" (
    "id" TEXT NOT NULL,
    "fightId" TEXT NOT NULL,
    "winner" "public"."Winner",
    "victoryMethod" TEXT,
    "notes" TEXT,
    "validatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "adminId" TEXT NOT NULL,

    CONSTRAINT "resultats_combats_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."paris" (
    "id" TEXT NOT NULL,
    "amount" BIGINT NOT NULL,
    "chosenFighter" "public"."FighterChoice" NOT NULL,
    "status" "public"."BetStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "acceptedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "creatorId" TEXT NOT NULL,
    "acceptorId" TEXT,
    "fightId" TEXT NOT NULL,
    "taggedUserId" TEXT,

    CONSTRAINT "paris_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."gains" (
    "id" TEXT NOT NULL,
    "amount" BIGINT NOT NULL,
    "distributedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userId" TEXT NOT NULL,
    "betId" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,

    CONSTRAINT "gains_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."commissions" (
    "id" TEXT NOT NULL,
    "amount" BIGINT NOT NULL,
    "type" "public"."CommissionType" NOT NULL,
    "deductedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "betId" TEXT,
    "transactionId" TEXT NOT NULL,

    CONSTRAINT "commissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."transactions" (
    "id" TEXT NOT NULL,
    "type" "public"."TransactionType" NOT NULL,
    "amount" BIGINT NOT NULL,
    "status" "public"."TransactionStatus" NOT NULL DEFAULT 'PENDING',
    "provider" "public"."MobileMoneyProvider",
    "externalRef" TEXT,
    "fees" BIGINT NOT NULL DEFAULT 0,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),
    "userId" TEXT NOT NULL,

    CONSTRAINT "transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."notifications" (
    "id" TEXT NOT NULL,
    "type" "public"."NotificationType" NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "readAt" TIMESTAMP(3),
    "userId" TEXT NOT NULL,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."audit_logs" (
    "id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "table" TEXT NOT NULL,
    "recordId" TEXT,
    "oldData" JSONB,
    "newData" JSONB,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userId" TEXT,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_phone_key" ON "public"."users"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "public"."users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "portefeuilles_userId_key" ON "public"."portefeuilles"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "resultats_combats_fightId_key" ON "public"."resultats_combats"("fightId");

-- AddForeignKey
ALTER TABLE "public"."portefeuilles" ADD CONSTRAINT "portefeuilles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."combats" ADD CONSTRAINT "combats_fighterAId_fkey" FOREIGN KEY ("fighterAId") REFERENCES "public"."combattants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."combats" ADD CONSTRAINT "combats_fighterBId_fkey" FOREIGN KEY ("fighterBId") REFERENCES "public"."combattants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."resultats_combats" ADD CONSTRAINT "resultats_combats_fightId_fkey" FOREIGN KEY ("fightId") REFERENCES "public"."combats"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."resultats_combats" ADD CONSTRAINT "resultats_combats_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "public"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."paris" ADD CONSTRAINT "paris_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "public"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."paris" ADD CONSTRAINT "paris_acceptorId_fkey" FOREIGN KEY ("acceptorId") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."paris" ADD CONSTRAINT "paris_fightId_fkey" FOREIGN KEY ("fightId") REFERENCES "public"."combats"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."paris" ADD CONSTRAINT "paris_taggedUserId_fkey" FOREIGN KEY ("taggedUserId") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."gains" ADD CONSTRAINT "gains_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."gains" ADD CONSTRAINT "gains_betId_fkey" FOREIGN KEY ("betId") REFERENCES "public"."paris"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."gains" ADD CONSTRAINT "gains_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "public"."transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."commissions" ADD CONSTRAINT "commissions_betId_fkey" FOREIGN KEY ("betId") REFERENCES "public"."paris"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."commissions" ADD CONSTRAINT "commissions_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "public"."transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."transactions" ADD CONSTRAINT "transactions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."notifications" ADD CONSTRAINT "notifications_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."audit_logs" ADD CONSTRAINT "audit_logs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
