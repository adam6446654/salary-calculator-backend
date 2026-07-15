import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  if (process.env.NODE_ENV === 'production')
    throw new Error('Synthetic development fixtures must never be seeded in production');
  const country = await prisma.country.upsert({
    where: { code: 'XT' },
    update: {},
    create: { code: 'XT', name: 'Example Test Jurisdiction', defaultCurrency: 'XTS' },
  });
  const year = await prisma.taxYear.upsert({
    where: {
      countryCode_year_ruleVersion: { countryCode: country.code, year: 2099, ruleVersion: 1 },
    },
    update: {},
    create: {
      countryCode: country.code,
      year: 2099,
      effectiveFrom: new Date('2099-01-01'),
      effectiveTo: new Date('2099-12-31'),
      currency: 'XTS',
      status: 'PUBLISHED',
      officialSourceName: 'Synthetic development fixture — not a real tax jurisdiction',
      officialSourceUrl: 'https://example.invalid/synthetic-tax-fixture',
      lastReviewedAt: new Date('2026-07-14'),
      publishedAt: new Date(),
    },
  });
  if ((await prisma.taxBracket.count({ where: { taxYearId: year.id } })) === 0) {
    await prisma.taxBracket.createMany({
      data: [
        {
          taxYearId: year.id,
          lowerBound: '0',
          upperBound: '50000',
          ratePercent: '10',
          sortOrder: 0,
        },
        {
          taxYearId: year.id,
          lowerBound: '50000',
          upperBound: null,
          ratePercent: '20',
          sortOrder: 1,
        },
      ],
    });
  }
  if (process.env.DEV_ADMIN_EMAIL && process.env.DEV_ADMIN_PASSWORD) {
    const passwordHash = await argon2.hash(process.env.DEV_ADMIN_PASSWORD, {
      type: argon2.argon2id,
    });
    await prisma.user.upsert({
      where: { email: process.env.DEV_ADMIN_EMAIL.toLowerCase() },
      update: {},
      create: {
        email: process.env.DEV_ADMIN_EMAIL.toLowerCase(),
        passwordHash,
        role: 'ADMIN',
        emailVerifiedAt: new Date(),
      },
    });
  }
}

void main().finally(async () => prisma.$disconnect());
