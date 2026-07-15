import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type SavedCalculation } from '@prisma/client';

import { PrismaService } from '../../common/database/prisma.service';
import { CalculationService } from '../calculation/calculation.service';
import type { OfferInput } from '../calculation/domain/calculation.types';
import type { SavedListQueryDto } from './dto/saved-work.dto';

@Injectable()
export class SavedCalculationsService {
  public constructor(
    private readonly prisma: PrismaService,
    private readonly calculations: CalculationService,
  ) {}

  public async create(
    userId: string,
    label: string | undefined,
    input: OfferInput,
  ): Promise<unknown> {
    const result = await this.calculations.calculate(input);
    return this.prisma.savedCalculation.create({
      data: {
        userId,
        label: label?.trim() || null,
        inputPayload: this.json(input),
        resultPayload: this.json(result),
        taxYearId: input.taxYearId,
        taxRuleVersion: result.taxRuleVersion,
      },
    });
  }

  public async list(
    userId: string,
    query: SavedListQueryDto,
  ): Promise<{ items: unknown[]; total: number; page: number; pageSize: number }> {
    const where: Prisma.SavedCalculationWhereInput = {
      userId,
      ...(query.search ? { label: { contains: query.search, mode: 'insensitive' } } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.savedCalculation.findMany({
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
          taxRuleVersion: true,
        },
      }),
      this.prisma.savedCalculation.count({ where }),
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

  public async detail(userId: string, id: string, admin = false): Promise<unknown> {
    const item = await this.prisma.savedCalculation.findUnique({
      where: { id },
      include: { taxYear: true },
    });
    if (!item)
      throw new NotFoundException({
        code: 'SAVED_CALCULATION_NOT_FOUND',
        message: 'Saved calculation not found',
      });
    if (!admin && item.userId !== userId)
      throw new ForbiddenException({
        code: 'RESOURCE_FORBIDDEN',
        message: 'This calculation belongs to another user',
      });
    return {
      ...item,
      displayResultPayload: item.recalculatedResultPayload ?? item.resultPayload,
      staleTaxData: item.taxYear !== null && item.taxRuleVersion !== item.taxYear.ruleVersion,
    };
  }

  public async rename(userId: string, id: string, label: string): Promise<unknown> {
    await this.assertOwner(userId, id);
    return this.prisma.savedCalculation.update({ where: { id }, data: { label: label.trim() } });
  }

  public async remove(userId: string, id: string, admin = false): Promise<void> {
    if (admin) {
      const exists = await this.prisma.savedCalculation.count({ where: { id } });
      if (!exists)
        throw new NotFoundException({
          code: 'SAVED_CALCULATION_NOT_FOUND',
          message: 'Saved calculation not found',
        });
    } else {
      await this.assertOwner(userId, id);
    }
    await this.prisma.savedCalculation.delete({ where: { id } });
  }

  public async recalculate(userId: string, id: string): Promise<unknown> {
    const item = await this.assertOwner(userId, id);
    const input = item.inputPayload as unknown as OfferInput;
    const result = await this.calculations.calculate(input);
    return this.prisma.savedCalculation.update({
      where: { id },
      data: {
        recalculatedResultPayload: this.json(result),
        recalculatedAt: new Date(),
      },
    });
  }

  private async assertOwner(userId: string, id: string): Promise<SavedCalculation> {
    const item = await this.prisma.savedCalculation.findUnique({ where: { id } });
    if (!item)
      throw new NotFoundException({
        code: 'SAVED_CALCULATION_NOT_FOUND',
        message: 'Saved calculation not found',
      });
    if (item.userId !== userId)
      throw new ForbiddenException({
        code: 'RESOURCE_FORBIDDEN',
        message: 'This calculation belongs to another user',
      });
    return item;
  }

  private json(value: unknown): Prisma.InputJsonValue {
    return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
  }
}
