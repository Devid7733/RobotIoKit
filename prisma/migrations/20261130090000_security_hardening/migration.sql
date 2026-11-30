-- Attempt counter for email verification codes
ALTER TABLE "User" ADD COLUMN "emailVerificationOtpAttempts" INTEGER NOT NULL DEFAULT 0;

-- Bumped on password change/reset so existing sessions are invalidated
ALTER TABLE "User" ADD COLUMN "sessionVersion" INTEGER NOT NULL DEFAULT 0;

-- Shared fixed-window rate limiter (works across serverless instances)
CREATE TABLE "RateLimit" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "resetAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RateLimit_pkey" PRIMARY KEY ("key")
);

CREATE INDEX "RateLimit_resetAt_idx" ON "RateLimit"("resetAt");
