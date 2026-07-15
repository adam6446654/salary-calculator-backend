import { createHash, randomBytes, randomUUID } from 'node:crypto';

import {
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Prisma, type User } from '@prisma/client';
import * as argon2 from 'argon2';

import type { AuthUser } from '../../common/auth/auth-user';
import { PrismaService } from '../../common/database/prisma.service';
import { EmailService } from '../email/email.service';

interface TokenPair {
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
}

interface RefreshClaims {
  sub: string;
  jti: string;
  familyId: string;
  tokenVersion: number;
  type: 'refresh';
}

@Injectable()
export class AuthService {
  public constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly email: EmailService,
  ) {}

  public async register(
    emailInput: string,
    password: string,
  ): Promise<{ id: string; email: string; verificationRequired: true }> {
    const email = emailInput.trim().toLowerCase();
    const passwordHash = await argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 65_536,
      timeCost: 3,
      parallelism: 1,
    });
    let user: User;
    try {
      user = await this.prisma.user.create({
        data: {
          email,
          passwordHash,
          termsAcceptedAt: new Date(),
          termsVersion: this.config.get<string>('TERMS_VERSION', '1.0'),
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException({
          code: 'EMAIL_ALREADY_REGISTERED',
          message: 'An account with this email already exists',
        });
      }
      throw error;
    }
    await this.issueVerification(user);
    return { id: user.id, email: user.email, verificationRequired: true };
  }

  public async login(
    emailInput: string,
    password: string,
  ): Promise<{ user: AuthUser; tokens: TokenPair }> {
    const user = await this.prisma.user.findUnique({
      where: { email: emailInput.trim().toLowerCase() },
    });
    const valid = user?.passwordHash ? await argon2.verify(user.passwordHash, password) : false;
    if (!user || !valid || user.status !== 'ACTIVE') {
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password',
      });
    }
    const tokens = await this.createTokenPair(user, randomUUID());
    return { user: this.toAuthUser(user), tokens };
  }

  public async refresh(rawToken: string): Promise<TokenPair> {
    let claims: RefreshClaims;
    try {
      claims = await this.jwt.verifyAsync<RefreshClaims>(rawToken, {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
      });
      if (claims.type !== 'refresh') throw new Error('wrong type');
    } catch {
      throw new UnauthorizedException({
        code: 'REFRESH_TOKEN_INVALID',
        message: 'Refresh token is invalid or expired',
      });
    }
    const hash = this.hashToken(rawToken);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hash },
      include: { user: true },
    });
    if (!stored || stored.familyId !== claims.familyId || stored.userId !== claims.sub) {
      throw new UnauthorizedException({
        code: 'REFRESH_TOKEN_INVALID',
        message: 'Refresh token is invalid or expired',
      });
    }
    if (stored.revokedAt || stored.replacedByTokenId) {
      await this.prisma.refreshToken.updateMany({
        where: { familyId: stored.familyId, revokedAt: null },
        data: { revokedAt: new Date(), reuseDetectedAt: new Date() },
      });
      throw new UnauthorizedException({
        code: 'REFRESH_TOKEN_REUSED',
        message: 'Refresh token reuse was detected; sign in again',
      });
    }
    if (
      stored.expiresAt <= new Date() ||
      stored.user.status !== 'ACTIVE' ||
      stored.user.tokenVersion !== claims.tokenVersion
    ) {
      throw new UnauthorizedException({
        code: 'REFRESH_TOKEN_INVALID',
        message: 'Refresh token is invalid or expired',
      });
    }

    return this.prisma.$transaction(async (transaction) => {
      const replacement = await this.createTokenPair(stored.user, stored.familyId, transaction);
      const replacementRow = await transaction.refreshToken.findUniqueOrThrow({
        where: { tokenHash: this.hashToken(replacement.refreshToken) },
      });
      const updated = await transaction.refreshToken.updateMany({
        where: { id: stored.id, revokedAt: null, replacedByTokenId: null },
        data: { revokedAt: new Date(), replacedByTokenId: replacementRow.id },
      });
      if (updated.count !== 1)
        throw new UnauthorizedException({
          code: 'REFRESH_TOKEN_REUSED',
          message: 'Refresh token was already rotated',
        });
      return replacement;
    });
  }

  public async logout(rawToken: string | undefined): Promise<void> {
    if (!rawToken) return;
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: this.hashToken(rawToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  public async resendVerification(user: AuthUser): Promise<void> {
    const record = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    if (record.emailVerifiedAt) return;
    const recent = await this.prisma.emailVerificationToken.count({
      where: { userId: user.id, createdAt: { gt: new Date(Date.now() - 60_000) } },
    });
    if (recent > 0)
      throw new HttpException(
        {
          code: 'VERIFICATION_RATE_LIMITED',
          message: 'Wait before requesting another verification email',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    await this.issueVerification(record);
  }

  public async verifyEmail(rawToken: string): Promise<void> {
    const tokenHash = this.hashToken(rawToken);
    await this.prisma.$transaction(async (transaction) => {
      const token = await transaction.emailVerificationToken.findUnique({ where: { tokenHash } });
      if (!token || token.usedAt || token.expiresAt <= new Date()) {
        throw new UnauthorizedException({
          code: 'VERIFICATION_TOKEN_INVALID',
          message: 'Verification token is invalid or expired',
        });
      }
      await transaction.emailVerificationToken.update({
        where: { id: token.id },
        data: { usedAt: new Date() },
      });
      await transaction.user.update({
        where: { id: token.userId },
        data: { emailVerifiedAt: new Date() },
      });
    });
  }

  public async forgotPassword(emailInput: string): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { email: emailInput.trim().toLowerCase() },
    });
    if (!user || user.status !== 'ACTIVE' || !user.passwordHash) return;
    const raw = randomBytes(32).toString('base64url');
    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: this.hashToken(raw),
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    });
    const url = `${this.config.getOrThrow<string>('FRONTEND_URL')}/reset-password?token=${encodeURIComponent(raw)}`;
    await this.email.passwordReset(user.email, url);
  }

  public async resetPassword(rawToken: string, password: string): Promise<void> {
    const tokenHash = this.hashToken(rawToken);
    const passwordHash = await argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 65_536,
      timeCost: 3,
      parallelism: 1,
    });
    await this.prisma.$transaction(async (transaction) => {
      const token = await transaction.passwordResetToken.findUnique({ where: { tokenHash } });
      if (!token || token.usedAt || token.expiresAt <= new Date()) {
        throw new UnauthorizedException({
          code: 'RESET_TOKEN_INVALID',
          message: 'Reset token is invalid or expired',
        });
      }
      await transaction.passwordResetToken.update({
        where: { id: token.id },
        data: { usedAt: new Date() },
      });
      await transaction.user.update({
        where: { id: token.userId },
        data: { passwordHash, tokenVersion: { increment: 1 } },
      });
      await transaction.refreshToken.updateMany({
        where: { userId: token.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });
  }

  public async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!user.passwordHash || !(await argon2.verify(user.passwordHash, currentPassword))) {
      throw new UnauthorizedException({
        code: 'CURRENT_PASSWORD_INVALID',
        message: 'Current password is incorrect',
      });
    }
    const passwordHash = await argon2.hash(newPassword, {
      type: argon2.argon2id,
      memoryCost: 65_536,
      timeCost: 3,
      parallelism: 1,
    });
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { passwordHash, tokenVersion: { increment: 1 } },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
  }

  private async issueVerification(user: User): Promise<void> {
    const raw = randomBytes(32).toString('base64url');
    await this.prisma.emailVerificationToken.create({
      data: {
        userId: user.id,
        tokenHash: this.hashToken(raw),
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
    });
    const url = `${this.config.getOrThrow<string>('FRONTEND_URL')}/verify-email?token=${encodeURIComponent(raw)}`;
    await this.email.verification(user.email, url, 'in 24 hours');
  }

  private async createTokenPair(
    user: User,
    familyId: string,
    transaction: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<TokenPair> {
    const jti = randomUUID();
    const refreshDays = this.config.get<number>('JWT_REFRESH_EXPIRY_DAYS', 30);
    const refreshExpiresAt = new Date(Date.now() + refreshDays * 24 * 60 * 60 * 1000);
    const accessToken = await this.jwt.signAsync(
      { sub: user.id, role: user.role, tokenVersion: user.tokenVersion, type: 'access' },
      {
        secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
        expiresIn: this.config.get<string>('JWT_ACCESS_EXPIRY', '15m') as never,
      },
    );
    const refreshToken = await this.jwt.signAsync(
      { sub: user.id, jti, familyId, tokenVersion: user.tokenVersion, type: 'refresh' },
      {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
        expiresIn: `${refreshDays}d` as never,
        jwtid: jti,
      },
    );
    await transaction.refreshToken.create({
      data: {
        userId: user.id,
        familyId,
        tokenHash: this.hashToken(refreshToken),
        expiresAt: refreshExpiresAt,
      },
    });
    return { accessToken, refreshToken, refreshExpiresAt };
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private toAuthUser(user: User): AuthUser {
    return {
      id: user.id,
      email: user.email,
      role: user.role,
      emailVerified: user.emailVerifiedAt !== null,
      tokenVersion: user.tokenVersion,
    };
  }
}
