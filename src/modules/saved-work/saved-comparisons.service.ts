import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type SavedComparison } from '@prisma/client';

import { PrismaService } from '../../common/database/prisma.service';
import { ConfigService } from '@nestjs/config';
import { ComparisonService } from '../comparison/comparison.service';
import type { ComparisonInput } from '../comparison/domain/comparison.types';
import type { SavedListQueryDto } from './dto/saved-work.dto';

@Injectable()
export class SavedComparisonsService {
  public constructor(
    private readonly prisma: PrismaService,
    private readonly comparisons: ComparisonService,
    private readonly config: ConfigService,
  ) {}

  public async create(
    userId: string,
    label: string | undefined,
    input: ComparisonInput,
  ): Promise<unknown> {
    const result = await this.comparisons.compare(input);
    const exchangeRateFetchedAt =
      result.exchangeRates
        .map((rate) => new Date(rate.fetchedAt))
        .sort((left, right) => left.getTime() - right.getTime())[0] ?? null;
    return this.prisma.savedComparison.create({
      data: {
        userId,
        label: label?.trim() || null,
        offerAInputPayload: this.json(input.offerA),
        offerBInputPayload: this.json(input.offerB),
        resultPayload: this.json(result),
        offerATaxYearId: input.offerA.taxYearId,
        offerBTaxYearId: input.offerB.taxYearId,
        offerATaxRuleVersion: result.offerA.taxRuleVersion,
        offerBTaxRuleVersion: result.offerB.taxRuleVersion,
        exchangeRateFetchedAt,
      },
    });
  }

  public async list(
    userId: string,
    query: SavedListQueryDto,
  ): Promise<{ items: unknown[]; total: number; page: number; pageSize: number }> {
    const where: Prisma.SavedComparisonWhereInput = {
      userId,
      ...(query.search ? { label: { contains: query.search, mode: 'insensitive' } } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.savedComparison.findMany({
        where,
        orderBy: { [query.sortBy]: query.sortOrder },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        select: {
          id: true,
          label: true,
          resultPayload: true,
          recalculatedResultPayload: true,
          recalculatedAt: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      this.prisma.savedComparison.count({ where }),
    ]);
    return {
      items: items.map((item) => ({
        ...item,
        displayResultPayload: item.recalculatedResultPayload ?? item.resultPayload,
      })),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  public async detail(userId: string, id: string): Promise<unknown> {
    const item = await this.assertOwner(userId, id);
    const [a, b] = await Promise.all([
      item.offerATaxYearId
        ? this.prisma.taxYear.findUnique({ where: { id: item.offerATaxYearId } })
        : null,
      item.offerBTaxYearId
        ? this.prisma.taxYear.findUnique({ where: { id: item.offerBTaxYearId } })
        : null,
    ]);
    return {
      ...item,
      displayResultPayload: item.recalculatedResultPayload ?? item.resultPayload,
      staleTaxData:
        (a !== null && a.ruleVersion !== item.offerATaxRuleVersion) ||
        (b !== null && b.ruleVersion !== item.offerBTaxRuleVersion),
      staleExchangeRate:
        item.exchangeRateFetchedAt !== null &&
        Date.now() - item.exchangeRateFetchedAt.getTime() >
          this.config.get<number>('CURRENCY_RATE_STALE_HOURS', 24) * 60 * 60 * 1000,
    };
  }

  public async rename(userId: string, id: string, label: string): Promise<unknown> {
    await this.assertOwner(userId, id);
    return this.prisma.savedComparison.update({ where: { id }, data: { label: label.trim() } });
  }

  public async remove(userId: string, id: string, admin = false): Promise<void> {
    if (admin) {
      const exists = await this.prisma.savedComparison.count({ where: { id } });
      if (!exists)
        throw new NotFoundException({
          code: 'SAVED_COMPARISON_NOT_FOUND',
          message: 'Saved comparison not found',
        });
    } else {
      await this.assertOwner(userId, id);
    }
    await this.prisma.savedComparison.delete({ where: { id } });
  }

  public async recalculate(userId: string, id: string): Promise<unknown> {
    const item = await this.assertOwner(userId, id);
    const input: ComparisonInput = {
      offerA: item.offerAInputPayload as unknown as ComparisonInput['offerA'],
      offerB: item.offerBInputPayload as unknown as ComparisonInput['offerB'],
    };
    const result = await this.comparisons.compare(input);
    return this.prisma.savedComparison.update({
      where: { id },
      data: {
        recalculatedResultPayload: this.json(result),
        recalculatedAt: new Date(),
      },
    });
  }

  private async assertOwner(userId: string, id: string): Promise<SavedComparison> {
    const item = await this.prisma.savedComparison.findUnique({ where: { id } });
    if (!item)
      throw new NotFoundException({
        code: 'SAVED_COMPARISON_NOT_FOUND',
        message: 'Saved comparison not found',
      });
    if (item.userId !== userId)
      throw new ForbiddenException({
        code: 'RESOURCE_FORBIDDEN',
        message: 'This comparison belongs to another user',
      });
    return item;
  }

  private json(value: unknown): Prisma.InputJsonValue {
    return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
  }
}
