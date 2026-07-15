import { createHash, randomBytes } from 'node:crypto';

import {
  ForbiddenException,
  GoneException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma, type SavedResourceType, type ShareLink } from '@prisma/client';

import type { AuthUser } from '../../common/auth/auth-user';
import { PrismaService } from '../../common/database/prisma.service';
import { EmailService } from '../email/email.service';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class SharingService {
  public constructor(
    private readonly prisma: PrismaService,
    private readonly email: EmailService,
    private readonly config: ConfigService,
  ) {}

  public async create(
    user: AuthUser,
    resourceType: SavedResourceType,
    resourceId: string,
    expiresAt?: string,
  ): Promise<unknown> {
    if (!user.emailVerified) {
      throw new ForbiddenException({
        code: 'EMAIL_VERIFICATION_REQUIRED',
        message: 'Verify your email before creating share links',
      });
    }
    const expiry = expiresAt ? new Date(expiresAt) : null;
    if (expiry && expiry <= new Date()) {
      throw new UnprocessableEntityException({
        code: 'SHARE_EXPIRY_INVALID',
        message: 'Share expiry must be in the future',
      });
    }
    const resource = await this.assertOwnership(user.id, resourceType, resourceId);
    const slug = randomBytes(24).toString('base64url');
    const link = await this.prisma.shareLink.create({
      data: {
        userId: user.id,
        resourceType,
        calculationId: resourceType === 'CALCULATION' ? resourceId : null,
        comparisonId: resourceType === 'COMPARISON' ? resourceId : null,
        slugHash: this.hash(slug),
        slugPrefix: slug.slice(0, 8),
        labelSnapshot: resource.label,
        snapshotPayload: resource.resultPayload as Prisma.InputJsonValue,
        expiresAt: expiry,
      },
    });
    await this.email.shareLink(
      user.email,
      `${resourceType === 'CALCULATION' ? 'Calculation' : 'Comparison'} share`,
      `${this.config.getOrThrow<string>('FRONTEND_URL')}/shared/${slug}`,
      link.expiresAt,
    );
    return {
      id: link.id,
      slug,
      resourceType,
      resourceId,
      expiresAt: link.expiresAt,
      status: 'ACTIVE',
    };
  }

  public async publicResult(slug: string): Promise<unknown> {
    const link = await this.prisma.shareLink.findUnique({
      where: { slugHash: this.hash(slug) },
      include: { calculation: true, comparison: true },
    });
    if (!link)
      throw new NotFoundException({
        code: 'SHARE_UNAVAILABLE',
        message: 'Shared result is unavailable',
      });
    if (link.revokedAt)
      throw new GoneException({
        code: 'SHARE_REVOKED',
        message: 'This share link has been revoked',
      });
    if (link.expiresAt && link.expiresAt <= new Date())
      throw new GoneException({ code: 'SHARE_EXPIRED', message: 'This share link has expired' });
    const resource = link.resourceType === 'CALCULATION' ? link.calculation : link.comparison;
    if (!resource)
      throw new NotFoundException({
        code: 'SHARE_UNAVAILABLE',
        message: 'Shared result is unavailable',
      });
    return {
      sharedCopy: true,
      readOnly: true,
      type: link.resourceType,
      label: link.labelSnapshot,
      result: link.snapshotPayload,
      calculatedAt: resource.updatedAt,
      expiresAt: link.expiresAt,
      notices: [
        'Tax and mandatory deduction figures are estimates, not tax, legal, or financial advice.',
        'Currency-normalized values depend on the exchange-rate timestamp shown in the result.',
      ],
    };
  }

  public async list(userId: string): Promise<unknown> {
    const links = await this.prisma.shareLink.findMany({
      where: { userId },
      select: {
        id: true,
        slugPrefix: true,
        resourceType: true,
        calculationId: true,
        comparisonId: true,
        expiresAt: true,
        revokedAt: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    const now = new Date();
    return links.map((link) => ({
      ...link,
      status: link.revokedAt
        ? 'REVOKED'
        : link.expiresAt && link.expiresAt <= now
          ? 'EXPIRED'
          : 'ACTIVE',
    }));
  }

  public async revoke(userId: string, id: string): Promise<void> {
    const link = await this.ownerLink(userId, id);
    if (!link.revokedAt)
      await this.prisma.shareLink.update({ where: { id }, data: { revokedAt: new Date() } });
  }

  public async regenerate(user: AuthUser, id: string): Promise<unknown> {
    const link = await this.ownerLink(user.id, id);
    await this.revoke(user.id, id);
    const resourceId = link.resourceType === 'CALCULATION' ? link.calculationId : link.comparisonId;
    if (!resourceId)
      throw new NotFoundException({
        code: 'SHARE_UNAVAILABLE',
        message: 'Shared resource is unavailable',
      });
    const reusableExpiry =
      link.expiresAt && link.expiresAt > new Date() ? link.expiresAt.toISOString() : undefined;
    return this.create(user, link.resourceType, resourceId, reusableExpiry);
  }

  public async updateExpiry(
    userId: string,
    id: string,
    expiresAt?: string | null,
  ): Promise<unknown> {
    await this.ownerLink(userId, id);
    const expiry = expiresAt ? new Date(expiresAt) : null;
    if (expiry && expiry <= new Date()) {
      throw new UnprocessableEntityException({
        code: 'SHARE_EXPIRY_INVALID',
        message: 'Share expiry must be in the future',
      });
    }
    return this.prisma.shareLink.update({ where: { id }, data: { expiresAt: expiry } });
  }

  private async assertOwnership(
    userId: string,
    type: SavedResourceType,
    resourceId: string,
  ): Promise<{ userId: string; label: string | null; resultPayload: Prisma.JsonValue }> {
    const resource =
      type === 'CALCULATION'
        ? await this.prisma.savedCalculation.findUnique({
            where: { id: resourceId },
            select: {
              userId: true,
              label: true,
              resultPayload: true,
              recalculatedResultPayload: true,
            },
          })
        : await this.prisma.savedComparison.findUnique({
            where: { id: resourceId },
            select: {
              userId: true,
              label: true,
              resultPayload: true,
              recalculatedResultPayload: true,
            },
          });
    if (!resource)
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Saved resource not found',
      });
    if (resource.userId !== userId)
      throw new ForbiddenException({
        code: 'RESOURCE_FORBIDDEN',
        message: 'Saved resource belongs to another user',
      });
    return {
      userId: resource.userId,
      label: resource.label,
      resultPayload: resource.recalculatedResultPayload ?? resource.resultPayload,
    };
  }

  private async ownerLink(userId: string, id: string): Promise<ShareLink> {
    const link = await this.prisma.shareLink.findUnique({ where: { id } });
    if (!link)
      throw new NotFoundException({ code: 'SHARE_NOT_FOUND', message: 'Share link not found' });
    if (link.userId !== userId)
      throw new ForbiddenException({
        code: 'RESOURCE_FORBIDDEN',
        message: 'Share link belongs to another user',
      });
    return link;
  }

  private hash(slug: string): string {
    return createHash('sha256').update(slug).digest('hex');
  }
}
