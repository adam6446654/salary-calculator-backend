import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  Prisma,
  type AccountStatus,
  type TaxDatasetStatus,
  type TaxYear,
  type UserRole,
} from '@prisma/client';
import Decimal from 'decimal.js';

import { PrismaService } from '../../common/database/prisma.service';
import { TaxDatasetValidator } from '../tax-engine/tax-dataset-validator';
import type {
  CountryDto,
  DeductionRuleDto,
  TaxBracketDto,
  TaxYearDto,
  UpdateDeductionRuleDto,
  UpdateTaxBracketDto,
  UpdateTaxYearDto,
} from './admin.dto';
import { AuditService } from './audit.service';

interface AuditContext {
  actorId: string;
  correlationId: string;
}

@Injectable()
export class AdminService {
  public constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly validator: TaxDatasetValidator,
  ) {}

  public async overview(): Promise<unknown> {
    const [countries, taxYears, users, incomplete] = await this.prisma.$transaction([
      this.prisma.country.count(),
      this.prisma.taxYear.count(),
      this.prisma.user.count(),
      this.prisma.taxYear.count({
        where: { OR: [{ taxBrackets: { none: {} } }, { officialSourceUrl: null }] },
      }),
    ]);
    return { countries, taxYears, users, incompleteTaxDatasets: incomplete };
  }

  public countries(): Promise<unknown> {
    return this.prisma.country.findMany({ orderBy: { name: 'asc' } });
  }

  public async createCountry(dto: CountryDto, context: AuditContext): Promise<unknown> {
    const value = await this.prisma.country.create({
      data: {
        code: dto.code.toUpperCase(),
        name: dto.name.trim(),
        defaultCurrency: dto.defaultCurrency.toUpperCase(),
        active: dto.active ?? true,
      },
    });
    await this.audit.record({
      ...context,
      action: 'COUNTRY_CREATED',
      entityType: 'Country',
      entityId: value.code,
      countryCode: value.code,
      after: value,
    });
    return value;
  }

  public async updateCountry(
    code: string,
    dto: Partial<CountryDto>,
    context: AuditContext,
  ): Promise<unknown> {
    const before = await this.prisma.country.findUnique({ where: { code } });
    if (!before)
      throw new NotFoundException({ code: 'COUNTRY_NOT_FOUND', message: 'Country not found' });
    const value = await this.prisma.country.update({
      where: { code },
      data: {
        name: dto.name?.trim(),
        defaultCurrency: dto.defaultCurrency?.toUpperCase(),
        active: dto.active,
      },
    });
    await this.audit.record({
      ...context,
      action: 'COUNTRY_UPDATED',
      entityType: 'Country',
      entityId: code,
      countryCode: code,
      before,
      after: value,
    });
    return value;
  }

  public taxYears(countryCode?: string): Promise<unknown> {
    return this.prisma.taxYear.findMany({
      where: countryCode ? { countryCode: countryCode.toUpperCase() } : {},
      include: { _count: { select: { taxBrackets: true, deductionRules: true } } },
      orderBy: [{ countryCode: 'asc' }, { year: 'desc' }, { ruleVersion: 'desc' }],
    });
  }

  public async createTaxYear(dto: TaxYearDto, context: AuditContext): Promise<unknown> {
    const from = new Date(dto.effectiveFrom);
    const to = dto.effectiveTo ? new Date(dto.effectiveTo) : null;
    if (to && to < from)
      throw new UnprocessableEntityException({
        code: 'EFFECTIVE_RANGE_INVALID',
        message: 'Effective end precedes start',
      });
    const overlap = await this.prisma.taxYear.count({
      where: {
        countryCode: dto.countryCode.toUpperCase(),
        status: { not: 'ARCHIVED' },
        effectiveFrom: { lte: to ?? new Date('9999-12-31') },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: from } }],
      },
    });
    if (overlap > 0)
      throw new ConflictException({
        code: 'TAX_YEAR_DATE_OVERLAP',
        message: 'Effective dates overlap another active dataset',
      });
    const value = await this.prisma.taxYear.create({
      data: {
        countryCode: dto.countryCode.toUpperCase(),
        year: dto.year,
        ruleVersion: dto.ruleVersion ?? 1,
        effectiveFrom: from,
        effectiveTo: to,
        currency: dto.currency.toUpperCase(),
        officialSourceName: dto.officialSourceName,
        officialSourceUrl: dto.officialSourceUrl,
        lastReviewedAt: dto.lastReviewedAt ? new Date(dto.lastReviewedAt) : null,
        requireContiguousBrackets: dto.requireContiguousBrackets ?? true,
        baseSalaryTaxable: dto.baseSalaryTaxable ?? true,
        bonusTaxable: dto.bonusTaxable ?? true,
        commissionTaxable: dto.commissionTaxable ?? true,
        employerContributionTaxable: dto.employerContributionTaxable ?? false,
        benefitsTaxable: dto.benefitsTaxable ?? false,
      },
    });
    await this.audit.record({
      ...context,
      action: 'TAX_YEAR_CREATED',
      entityType: 'TaxYear',
      entityId: value.id,
      countryCode: value.countryCode,
      taxYear: value.year,
      after: value,
    });
    return value;
  }

  public async updateTaxYear(
    id: string,
    dto: UpdateTaxYearDto,
    context: AuditContext,
  ): Promise<unknown> {
    const before = await this.year(id);
    this.assertDraft(before.status);
    const from = dto.effectiveFrom ? new Date(dto.effectiveFrom) : before.effectiveFrom;
    const to = dto.effectiveTo ? new Date(dto.effectiveTo) : before.effectiveTo;
    if (to && to < from) {
      throw new UnprocessableEntityException({
        code: 'EFFECTIVE_RANGE_INVALID',
        message: 'Effective end precedes start',
      });
    }
    const overlap = await this.prisma.taxYear.count({
      where: {
        id: { not: id },
        countryCode: before.countryCode,
        status: { not: 'ARCHIVED' },
        effectiveFrom: { lte: to ?? new Date('9999-12-31') },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: from } }],
      },
    });
    if (overlap > 0) {
      throw new ConflictException({
        code: 'TAX_YEAR_DATE_OVERLAP',
        message: 'Effective dates overlap another active dataset',
      });
    }
    const value = await this.prisma.taxYear.update({
      where: { id },
      data: {
        year: dto.year,
        ruleVersion: dto.ruleVersion,
        effectiveFrom: dto.effectiveFrom ? from : undefined,
        effectiveTo: dto.effectiveTo ? to : undefined,
        currency: dto.currency?.toUpperCase(),
        officialSourceName: dto.officialSourceName,
        officialSourceUrl: dto.officialSourceUrl,
        lastReviewedAt: dto.lastReviewedAt ? new Date(dto.lastReviewedAt) : undefined,
        requireContiguousBrackets: dto.requireContiguousBrackets,
        baseSalaryTaxable: dto.baseSalaryTaxable,
        bonusTaxable: dto.bonusTaxable,
        commissionTaxable: dto.commissionTaxable,
        employerContributionTaxable: dto.employerContributionTaxable,
        benefitsTaxable: dto.benefitsTaxable,
      },
    });
    await this.audit.record({
      ...context,
      action: 'TAX_YEAR_UPDATED',
      entityType: 'TaxYear',
      entityId: id,
      countryCode: value.countryCode,
      taxYear: value.year,
      before,
      after: value,
    });
    return value;
  }

  public async duplicateTaxYear(
    id: string,
    targetYear: number,
    context: AuditContext,
  ): Promise<unknown> {
    if (targetYear < 1900 || targetYear > 2200) {
      throw new UnprocessableEntityException({
        code: 'TAX_YEAR_INVALID',
        message: 'Target year must be between 1900 and 2200',
      });
    }
    const source = await this.prisma.taxYear.findUnique({
      where: { id },
      include: { taxBrackets: true, deductionRules: true },
    });
    if (!source)
      throw new NotFoundException({ code: 'TAX_YEAR_NOT_FOUND', message: 'Tax year not found' });
    if (
      (await this.prisma.taxYear.count({
        where: { countryCode: source.countryCode, year: targetYear },
      })) > 0
    ) {
      throw new ConflictException({
        code: 'TAX_YEAR_DUPLICATE',
        message: 'A dataset already exists for the target country and year',
      });
    }
    const value = await this.prisma.$transaction(async (transaction) => {
      const created = await transaction.taxYear.create({
        data: {
          countryCode: source.countryCode,
          year: targetYear,
          effectiveFrom: new Date(`${targetYear}-01-01`),
          effectiveTo: new Date(`${targetYear}-12-31`),
          currency: source.currency,
          ruleVersion: 1,
          status: 'DRAFT',
          requireContiguousBrackets: source.requireContiguousBrackets,
          baseSalaryTaxable: source.baseSalaryTaxable,
          bonusTaxable: source.bonusTaxable,
          commissionTaxable: source.commissionTaxable,
          employerContributionTaxable: source.employerContributionTaxable,
          benefitsTaxable: source.benefitsTaxable,
          officialSourceName: source.officialSourceName,
        },
      });
      if (source.taxBrackets.length) {
        await transaction.taxBracket.createMany({
          data: source.taxBrackets.map((row) => ({
            taxYearId: created.id,
            lowerBound: row.lowerBound,
            upperBound: row.upperBound,
            ratePercent: row.ratePercent,
            sortOrder: row.sortOrder,
          })),
        });
      }
      if (source.deductionRules.length) {
        await transaction.deductionRule.createMany({
          data: source.deductionRules.map((row) => ({
            taxYearId: created.id,
            name: row.name,
            kind: row.kind,
            ratePercent: row.ratePercent,
            flatAmount: row.flatAmount,
            capAmount: row.capAmount,
            taxableBasis: row.taxableBasis,
            description: row.description,
            active: row.active,
            sortOrder: row.sortOrder,
          })),
        });
      }
      return created;
    });
    await this.audit.record({
      ...context,
      action: 'TAX_YEAR_DUPLICATED',
      entityType: 'TaxYear',
      entityId: value.id,
      countryCode: value.countryCode,
      taxYear: value.year,
      after: { sourceTaxYearId: id },
    });
    return value;
  }

  public async addBracket(
    taxYearId: string,
    dto: TaxBracketDto,
    context: AuditContext,
  ): Promise<unknown> {
    const year = await this.year(taxYearId);
    this.assertDraft(year.status);
    const siblings = await this.prisma.taxBracket.findMany({ where: { taxYearId } });
    const candidate = [
      ...siblings.map((row) => ({
        lowerBound: row.lowerBound.toString(),
        upperBound: row.upperBound?.toString() ?? null,
        ratePercent: row.ratePercent.toString(),
        sortOrder: row.sortOrder,
      })),
      {
        lowerBound: dto.lowerBound,
        upperBound: dto.upperBound ?? null,
        ratePercent: dto.ratePercent,
        sortOrder: dto.sortOrder,
      },
    ];
    const issues = this.validator.validateBrackets(candidate, year.requireContiguousBrackets);
    if (issues.length)
      throw new ConflictException({
        code: 'TAX_BRACKETS_INVALID',
        message: 'Tax brackets are invalid',
        errors: issues,
      });
    const value = await this.prisma.taxBracket.create({
      data: {
        taxYearId,
        lowerBound: dto.lowerBound,
        upperBound: dto.upperBound ?? null,
        ratePercent: dto.ratePercent,
        sortOrder: dto.sortOrder,
      },
    });
    await this.audit.record({
      ...context,
      action: 'TAX_BRACKET_CREATED',
      entityType: 'TaxBracket',
      entityId: value.id,
      countryCode: year.countryCode,
      taxYear: year.year,
      after: value,
    });
    return value;
  }

  public async addDeduction(
    taxYearId: string,
    dto: DeductionRuleDto,
    context: AuditContext,
  ): Promise<unknown> {
    const year = await this.year(taxYearId);
    this.assertDraft(year.status);
    if (
      (dto.kind === 'PERCENTAGE' && dto.ratePercent === undefined) ||
      (dto.kind === 'FLAT' && dto.flatAmount === undefined) ||
      (dto.kind === 'PERCENTAGE' && dto.flatAmount !== undefined) ||
      (dto.kind === 'FLAT' && dto.ratePercent !== undefined) ||
      (dto.ratePercent !== undefined && new Decimal(dto.ratePercent).gt(100))
    ) {
      throw new UnprocessableEntityException({
        code: 'DEDUCTION_CONFIGURATION_INVALID',
        message: 'Provide exactly the value required by the deduction kind',
      });
    }
    const value = await this.prisma.deductionRule.create({
      data: {
        taxYearId,
        name: dto.name.trim(),
        kind: dto.kind,
        ratePercent: dto.ratePercent,
        flatAmount: dto.flatAmount,
        capAmount: dto.capAmount,
        taxableBasis: dto.taxableBasis,
        description: dto.description,
        active: dto.active ?? true,
        sortOrder: dto.sortOrder ?? 0,
      },
    });
    await this.audit.record({
      ...context,
      action: 'DEDUCTION_CREATED',
      entityType: 'DeductionRule',
      entityId: value.id,
      countryCode: year.countryCode,
      taxYear: year.year,
      after: value,
    });
    return value;
  }

  public async updateBracket(
    id: string,
    dto: UpdateTaxBracketDto,
    context: AuditContext,
  ): Promise<unknown> {
    const before = await this.prisma.taxBracket.findUnique({
      where: { id },
      include: { taxYear: true },
    });
    if (!before)
      throw new NotFoundException({
        code: 'TAX_BRACKET_NOT_FOUND',
        message: 'Tax bracket not found',
      });
    this.assertDraft(before.taxYear.status);
    const siblings = await this.prisma.taxBracket.findMany({
      where: { taxYearId: before.taxYearId, id: { not: id } },
    });
    const candidate = [
      ...siblings.map((row) => ({
        lowerBound: row.lowerBound.toString(),
        upperBound: row.upperBound?.toString() ?? null,
        ratePercent: row.ratePercent.toString(),
        sortOrder: row.sortOrder,
      })),
      {
        lowerBound: dto.lowerBound ?? before.lowerBound.toString(),
        upperBound:
          dto.upperBound === undefined ? (before.upperBound?.toString() ?? null) : dto.upperBound,
        ratePercent: dto.ratePercent ?? before.ratePercent.toString(),
        sortOrder: dto.sortOrder ?? before.sortOrder,
      },
    ];
    const issues = this.validator.validateBrackets(
      candidate,
      before.taxYear.requireContiguousBrackets,
    );
    if (issues.length)
      throw new ConflictException({
        code: 'TAX_BRACKETS_INVALID',
        message: 'Tax brackets are invalid',
        errors: issues,
      });
    const value = await this.prisma.taxBracket.update({
      where: { id },
      data: {
        lowerBound: dto.lowerBound,
        upperBound: dto.upperBound,
        ratePercent: dto.ratePercent,
        sortOrder: dto.sortOrder,
      },
    });
    await this.audit.record({
      ...context,
      action: 'TAX_BRACKET_UPDATED',
      entityType: 'TaxBracket',
      entityId: id,
      countryCode: before.taxYear.countryCode,
      taxYear: before.taxYear.year,
      before,
      after: value,
    });
    return value;
  }

  public async deleteBracket(id: string, context: AuditContext): Promise<void> {
    const before = await this.prisma.taxBracket.findUnique({
      where: { id },
      include: { taxYear: true },
    });
    if (!before)
      throw new NotFoundException({
        code: 'TAX_BRACKET_NOT_FOUND',
        message: 'Tax bracket not found',
      });
    this.assertDraft(before.taxYear.status);
    await this.prisma.taxBracket.delete({ where: { id } });
    await this.audit.record({
      ...context,
      action: 'TAX_BRACKET_DELETED',
      entityType: 'TaxBracket',
      entityId: id,
      countryCode: before.taxYear.countryCode,
      taxYear: before.taxYear.year,
      before,
    });
  }

  public async updateDeduction(
    id: string,
    dto: UpdateDeductionRuleDto,
    context: AuditContext,
  ): Promise<unknown> {
    const before = await this.prisma.deductionRule.findUnique({
      where: { id },
      include: { taxYear: true },
    });
    if (!before)
      throw new NotFoundException({
        code: 'DEDUCTION_RULE_NOT_FOUND',
        message: 'Deduction rule not found',
      });
    this.assertDraft(before.taxYear.status);
    const kind = dto.kind ?? before.kind;
    const rate = dto.ratePercent ?? before.ratePercent?.toString();
    const flat = dto.flatAmount ?? before.flatAmount?.toString();
    if (
      (kind === 'PERCENTAGE' && !rate) ||
      (kind === 'FLAT' && !flat) ||
      (dto.ratePercent !== undefined && dto.flatAmount !== undefined) ||
      (kind === 'PERCENTAGE' && rate !== undefined && new Decimal(rate).gt(100))
    ) {
      throw new UnprocessableEntityException({
        code: 'DEDUCTION_CONFIGURATION_INVALID',
        message: 'The deduction value does not match its kind',
      });
    }
    const value = await this.prisma.deductionRule.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        kind: dto.kind,
        ratePercent: kind === 'PERCENTAGE' ? rate : null,
        flatAmount: kind === 'FLAT' ? flat : null,
        capAmount: dto.capAmount,
        taxableBasis: dto.taxableBasis,
        description: dto.description,
        active: dto.active,
        sortOrder: dto.sortOrder,
      },
    });
    await this.audit.record({
      ...context,
      action: 'DEDUCTION_UPDATED',
      entityType: 'DeductionRule',
      entityId: id,
      countryCode: before.taxYear.countryCode,
      taxYear: before.taxYear.year,
      before,
      after: value,
    });
    return value;
  }

  public async deleteDeduction(id: string, context: AuditContext): Promise<void> {
    const before = await this.prisma.deductionRule.findUnique({
      where: { id },
      include: { taxYear: true },
    });
    if (!before)
      throw new NotFoundException({
        code: 'DEDUCTION_RULE_NOT_FOUND',
        message: 'Deduction rule not found',
      });
    this.assertDraft(before.taxYear.status);
    await this.prisma.deductionRule.delete({ where: { id } });
    await this.audit.record({
      ...context,
      action: 'DEDUCTION_DELETED',
      entityType: 'DeductionRule',
      entityId: id,
      countryCode: before.taxYear.countryCode,
      taxYear: before.taxYear.year,
      before,
    });
  }

  public async changeDatasetStatus(
    id: string,
    status: TaxDatasetStatus,
    context: AuditContext,
  ): Promise<unknown> {
    const before = await this.year(id);
    if (status === 'PUBLISHED') {
      const brackets = await this.prisma.taxBracket.findMany({ where: { taxYearId: id } });
      const issues = this.validator.validateBrackets(
        brackets.map((row) => ({
          lowerBound: row.lowerBound.toString(),
          upperBound: row.upperBound?.toString() ?? null,
          ratePercent: row.ratePercent.toString(),
          sortOrder: row.sortOrder,
        })),
        before.requireContiguousBrackets,
      );
      if (!before.officialSourceUrl)
        issues.push('Official source URL is required before publication');
      if (issues.length)
        throw new UnprocessableEntityException({
          code: 'TAX_DATASET_INCOMPLETE',
          message: 'Dataset cannot be published',
          errors: issues,
        });
    }
    const now = new Date();
    const value = await this.prisma.taxYear.update({
      where: { id },
      data: {
        status,
        publishedAt: status === 'PUBLISHED' ? now : before.publishedAt,
        archivedAt: status === 'ARCHIVED' ? now : null,
      },
    });
    await this.audit.record({
      ...context,
      action: `TAX_DATASET_${status}`,
      entityType: 'TaxYear',
      entityId: id,
      countryCode: value.countryCode,
      taxYear: value.year,
      before,
      after: value,
    });
    return value;
  }

  public async users(
    page = 1,
    pageSize = 20,
    filters?: { search?: string; role?: UserRole; status?: AccountStatus },
  ): Promise<unknown> {
    const where = {
      email: filters?.search
        ? { contains: filters.search, mode: 'insensitive' as const }
        : undefined,
      role: filters?.role,
      status: filters?.status,
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          email: true,
          role: true,
          status: true,
          emailVerifiedAt: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      this.prisma.user.count({ where }),
    ]);
    return { items, total, page, pageSize };
  }

  public async manageUser(
    targetId: string,
    actorId: string,
    data: { status?: AccountStatus; role?: UserRole },
    correlationId: string,
  ): Promise<unknown> {
    if (targetId === actorId && data.status === 'DISABLED')
      throw new ForbiddenException({
        code: 'ADMIN_SELF_DISABLE_FORBIDDEN',
        message: 'Administrators cannot disable their own account',
      });
    const before = await this.prisma.user.findUnique({ where: { id: targetId } });
    if (!before) throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User not found' });
    const value = await this.prisma.user.update({
      where: { id: targetId },
      data: {
        status: data.status,
        role: data.role,
        disabledById: data.status === 'DISABLED' ? actorId : null,
        tokenVersion: data.status === 'DISABLED' ? { increment: 1 } : undefined,
      },
    });
    if (data.status === 'DISABLED')
      await this.prisma.refreshToken.updateMany({
        where: { userId: targetId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    await this.audit.record({
      actorId,
      correlationId,
      action: 'USER_MANAGED',
      entityType: 'User',
      entityId: targetId,
      before: { role: before.role, status: before.status },
      after: { role: value.role, status: value.status },
    });
    return { id: value.id, email: value.email, role: value.role, status: value.status };
  }

  public async auditLogs(
    page = 1,
    pageSize = 50,
    filters?: { action?: string; entityType?: string; countryCode?: string; taxYear?: number },
  ): Promise<unknown> {
    const where: Prisma.AuditLogWhereInput = {
      action: filters?.action,
      entityType: filters?.entityType,
      countryCode: filters?.countryCode?.toUpperCase(),
      taxYear: filters?.taxYear,
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
        include: { actor: { select: { id: true, email: true } } },
      }),
      this.prisma.auditLog.count({ where }),
    ]);
    return { items, total, page, pageSize };
  }

  private async year(id: string): Promise<TaxYear> {
    const year = await this.prisma.taxYear.findUnique({ where: { id } });
    if (!year)
      throw new NotFoundException({ code: 'TAX_YEAR_NOT_FOUND', message: 'Tax year not found' });
    return year;
  }

  private assertDraft(status: TaxDatasetStatus): void {
    if (status !== 'DRAFT')
      throw new ConflictException({
        code: 'PUBLISHED_DATASET_IMMUTABLE',
        message: 'Only draft tax datasets may be edited',
      });
  }
}
