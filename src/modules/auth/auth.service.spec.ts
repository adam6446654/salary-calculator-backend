import { createHash } from 'node:crypto';

import type { ConfigService } from '@nestjs/config';
import type { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';

import type { PrismaService } from '../../common/database/prisma.service';
import type { EmailService } from '../email/email.service';
import { AuthService } from './auth.service';

jest.mock('argon2', () => ({
  argon2id: 2,
  hash: jest.fn(async () => 'argon-hash'),
  verify: jest.fn(async () => true),
}));

const user = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'jane@example.com',
  passwordHash: 'argon-hash',
  role: 'USER' as const,
  status: 'ACTIVE' as const,
  emailVerifiedAt: null,
  tokenVersion: 0,
  createdAt: new Date(),
  updatedAt: new Date(),
  disabledById: null,
};

function setup() {
  const prisma = {
    user: {
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      findUniqueOrThrow: jest.fn(),
    },
    refreshToken: {
      create: jest.fn(),
      findUnique: jest.fn(),
      updateMany: jest.fn(),
      findUniqueOrThrow: jest.fn(),
    },
    emailVerificationToken: {
      create: jest.fn(),
      count: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    passwordResetToken: { create: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
    $transaction: jest.fn(),
  };
  const jwt = { signAsync: jest.fn(), verifyAsync: jest.fn() };
  const config = {
    getOrThrow: jest.fn((key: string) => {
      const values: Record<string, string> = {
        JWT_ACCESS_SECRET: 'access-secret',
        JWT_REFRESH_SECRET: 'refresh-secret',
        FRONTEND_URL: 'https://frontend.example',
      };
      return values[key];
    }),
    get: jest.fn((_key: string, fallback: unknown) => fallback),
  };
  const email = { verification: jest.fn(), passwordReset: jest.fn() };
  const service = new AuthService(
    prisma as unknown as PrismaService,
    jwt as unknown as JwtService,
    config as unknown as ConfigService,
    email as unknown as EmailService,
  );
  return { service, prisma, jwt, email };
}

describe('AuthService', () => {
  it('normalizes registration, hashes the password, persists no raw secret, and queues verification', async () => {
    const { service, prisma, email } = setup();
    prisma.user.create.mockResolvedValue(user);
    prisma.emailVerificationToken.create.mockResolvedValue({});
    email.verification.mockResolvedValue(undefined);
    await expect(service.register(' Jane@Example.COM ', 'StrongPass1')).resolves.toEqual({
      id: user.id,
      email: user.email,
      verificationRequired: true,
    });
    expect(argon2.hash).toHaveBeenCalledWith('StrongPass1', expect.objectContaining({ type: 2 }));
    expect(prisma.user.create).toHaveBeenCalledWith({
      data: {
        email: 'jane@example.com',
        passwordHash: 'argon-hash',
        termsAcceptedAt: expect.any(Date),
        termsVersion: '1.0',
      },
    });
    expect(email.verification).toHaveBeenCalledWith(
      user.email,
      expect.stringContaining('/verify-email?token='),
      'in 24 hours',
    );
  });

  it('returns generic invalid credentials for unknown and disabled users', async () => {
    const { service, prisma } = setup();
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(service.login('nobody@example.com', 'Wrong1')).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'INVALID_CREDENTIALS' }),
    });
    prisma.user.findUnique.mockResolvedValue({ ...user, status: 'DISABLED' });
    await expect(service.login(user.email, 'StrongPass1')).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'INVALID_CREDENTIALS' }),
    });
  });

  it('detects refresh-token replay and revokes the whole token family', async () => {
    const { service, prisma, jwt } = setup();
    jwt.verifyAsync.mockResolvedValue({
      sub: user.id,
      jti: 'jti',
      familyId: '22222222-2222-4222-8222-222222222222',
      tokenVersion: 0,
      type: 'refresh',
    });
    prisma.refreshToken.findUnique.mockResolvedValue({
      id: 'token-id',
      userId: user.id,
      familyId: '22222222-2222-4222-8222-222222222222',
      tokenHash: createHash('sha256').update('raw-token').digest('hex'),
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: new Date(),
      replacedByTokenId: 'replacement',
      reuseDetectedAt: null,
      createdAt: new Date(),
      user,
    });
    prisma.refreshToken.updateMany.mockResolvedValue({ count: 1 });
    await expect(service.refresh('raw-token')).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'REFRESH_TOKEN_REUSED' }),
    });
    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ familyId: '22222222-2222-4222-8222-222222222222' }),
      }),
    );
  });

  it('rotates a valid refresh token atomically and links it to the replacement hash', async () => {
    const { service, prisma, jwt } = setup();
    const familyId = '22222222-2222-4222-8222-222222222222';
    jwt.verifyAsync.mockResolvedValue({
      sub: user.id,
      jti: 'old-jti',
      familyId,
      tokenVersion: 0,
      type: 'refresh',
    });
    prisma.refreshToken.findUnique.mockResolvedValue({
      id: 'old-token-id',
      userId: user.id,
      familyId,
      tokenHash: createHash('sha256').update('old-raw-token').digest('hex'),
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      replacedByTokenId: null,
      reuseDetectedAt: null,
      createdAt: new Date(),
      user,
    });
    jwt.signAsync
      .mockResolvedValueOnce('new-access-token')
      .mockResolvedValueOnce('new-refresh-token');
    prisma.refreshToken.create.mockResolvedValue({});
    prisma.refreshToken.findUniqueOrThrow.mockResolvedValue({ id: 'new-token-id' });
    prisma.refreshToken.updateMany.mockResolvedValue({ count: 1 });
    prisma.$transaction.mockImplementation(
      async (callback: (transaction: typeof prisma) => Promise<unknown>): Promise<unknown> =>
        callback(prisma),
    );

    await expect(service.refresh('old-raw-token')).resolves.toEqual(
      expect.objectContaining({
        accessToken: 'new-access-token',
        refreshToken: 'new-refresh-token',
      }),
    );
    expect(prisma.refreshToken.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: user.id,
        familyId,
        tokenHash: createHash('sha256').update('new-refresh-token').digest('hex'),
      }),
    });
    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
      where: { id: 'old-token-id', revokedAt: null, replacedByTokenId: null },
      data: { revokedAt: expect.any(Date), replacedByTokenId: 'new-token-id' },
    });
  });

  it('keeps forgot-password responses account-agnostic and sends only for eligible users', async () => {
    const { service, prisma, email } = setup();
    prisma.user.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce(user);
    prisma.passwordResetToken.create.mockResolvedValue({});
    email.passwordReset.mockResolvedValue(undefined);
    await service.forgotPassword('missing@example.com');
    expect(email.passwordReset).not.toHaveBeenCalled();
    await service.forgotPassword(user.email);
    expect(email.passwordReset).toHaveBeenCalledWith(
      user.email,
      expect.stringContaining('/reset-password?token='),
    );
  });

  it('logs in with a short-lived access token and a hashed persisted refresh token', async () => {
    const { service, prisma, jwt } = setup();
    prisma.user.findUnique.mockResolvedValue(user);
    jwt.signAsync.mockResolvedValueOnce('access-token').mockResolvedValueOnce('refresh-token');
    prisma.refreshToken.create.mockResolvedValue({});

    const result = await service.login(' Jane@Example.com ', 'StrongPass1');

    expect(result.user).toEqual(expect.objectContaining({ id: user.id, email: user.email }));
    expect(result.tokens).toEqual(
      expect.objectContaining({ accessToken: 'access-token', refreshToken: 'refresh-token' }),
    );
    expect(jwt.signAsync).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ jti: expect.any(String) }),
      expect.not.objectContaining({ jwtid: expect.anything() }),
    );
    expect(prisma.refreshToken.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: user.id,
        tokenHash: createHash('sha256').update('refresh-token').digest('hex'),
      }),
    });
  });

  it('verifies an unexpired email token once in a transaction', async () => {
    const { service, prisma } = setup();
    const token = {
      id: 'verification-1',
      userId: user.id,
      usedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
    };
    prisma.emailVerificationToken.findUnique.mockResolvedValue(token);
    prisma.emailVerificationToken.update.mockResolvedValue({});
    prisma.user.update.mockResolvedValue({});
    prisma.$transaction.mockImplementation(
      async (callback: (transaction: typeof prisma) => Promise<unknown>): Promise<unknown> =>
        callback(prisma),
    );

    await service.verifyEmail('verification-token');

    expect(prisma.emailVerificationToken.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: token.id }, data: { usedAt: expect.any(Date) } }),
    );
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: user.id },
        data: { emailVerifiedAt: expect.any(Date) },
      }),
    );
  });

  it('rejects expired password-reset tokens without changing credentials', async () => {
    const { service, prisma } = setup();
    prisma.passwordResetToken.findUnique.mockResolvedValue({
      id: 'reset-1',
      userId: user.id,
      usedAt: null,
      expiresAt: new Date(Date.now() - 1),
    });
    prisma.$transaction.mockImplementation(
      async (callback: (transaction: typeof prisma) => Promise<unknown>): Promise<unknown> =>
        callback(prisma),
    );

    await expect(service.resetPassword('expired-token', 'NewStrongPass1')).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'RESET_TOKEN_INVALID' }),
    });
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('changes a password and invalidates every active session', async () => {
    const { service, prisma } = setup();
    prisma.user.findUniqueOrThrow.mockResolvedValue(user);
    prisma.user.update.mockResolvedValue({});
    prisma.refreshToken.updateMany.mockResolvedValue({ count: 2 });
    prisma.$transaction.mockImplementation((operations) => Promise.all(operations));

    await service.changePassword(user.id, 'StrongPass1', 'NewStrongPass1');

    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { passwordHash: 'argon-hash', tokenVersion: { increment: 1 } },
      }),
    );
    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: user.id, revokedAt: null } }),
    );
  });

  it('makes logout idempotent and stores no raw refresh token', async () => {
    const { service, prisma } = setup();
    prisma.refreshToken.updateMany.mockResolvedValue({ count: 1 });

    await service.logout(undefined);
    expect(prisma.refreshToken.updateMany).not.toHaveBeenCalled();
    await service.logout('raw-token');
    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          tokenHash: createHash('sha256').update('raw-token').digest('hex'),
          revokedAt: null,
        },
      }),
    );
  });
});
