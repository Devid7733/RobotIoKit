import prisma from "@/lib/prisma";

export function findUserByEmail(email) {
  return prisma.user.findUnique({
    where: { email }
  });
}

export function findUserById(userId) {
  return prisma.user.findUnique({
    where: { id: userId }
  });
}

export function createUser(data) {
  return prisma.user.create({ data });
}

export function updateUserEmailOtp(userId, data) {
  return prisma.user.update({
    where: { id: userId },
    data
  });
}

export function markUserEmailVerified(userId) {
  return prisma.user.update({
    where: { id: userId },
    data: {
      emailVerified: new Date(),
      emailVerificationOtpHash: null,
      emailVerificationOtpExpiresAt: null,
      emailVerificationSentAt: null,
      emailVerificationOtpAttempts: 0
    }
  });
}

// Atomically consume one verification attempt. Returns false once the limit is
// reached, so parallel guesses cannot all slip past a read-then-check.
export async function claimEmailOtpAttempt(userId, limit) {
  const result = await prisma.user.updateMany({
    where: { id: userId, emailVerified: null, emailVerificationOtpAttempts: { lt: limit } },
    data: { emailVerificationOtpAttempts: { increment: 1 } }
  });
  return result.count === 1;
}

// Bumping sessionVersion invalidates every existing session for this user.
export function updateUserPassword(userId, password) {
  return prisma.user.update({
    where: { id: userId },
    data: { password, sessionVersion: { increment: 1 } }
  });
}

export function createPasswordResetToken(data) {
  return prisma.passwordResetToken.create({ data });
}

export function findLatestPasswordResetToken(email) {
  return prisma.passwordResetToken.findFirst({
    where: { email },
    orderBy: { createdAt: "desc" }
  });
}

// Atomically consume one attempt on an unused token. Returns false when the
// token is already used or its attempt limit is reached.
export async function claimPasswordResetTokenAttempt(tokenId, limit) {
  const result = await prisma.passwordResetToken.updateMany({
    where: { id: tokenId, usedAt: null, attempts: { lt: limit } },
    data: { attempts: { increment: 1 } }
  });
  return result.count === 1;
}

// Marks the token used only if no concurrent request did first.
export async function markPasswordResetTokenUsed(tokenId) {
  const result = await prisma.passwordResetToken.updateMany({
    where: { id: tokenId, usedAt: null },
    data: { usedAt: new Date() }
  });
  return result.count === 1;
}
