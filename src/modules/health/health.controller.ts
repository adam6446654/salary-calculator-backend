import { Controller, Get, ServiceUnavailableException, VERSION_NEUTRAL } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

import { PrismaService } from '../../common/database/prisma.service';
import { Public } from '../../common/auth/public.decorator';
import { HealthResponseDto, ReadinessResponseDto } from '../../common/http/response.dto';

@ApiTags('operations')
@Controller({ version: VERSION_NEUTRAL })
export class HealthController {
  public constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  @Get('health')
  @Public()
  @ApiOperation({ summary: 'Process liveness' })
  @ApiOkResponse({ type: HealthResponseDto })
  public health(): { status: 'ok'; timestamp: string } {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }

  @Get('ready')
  @Public()
  @ApiOperation({ summary: 'Database and Redis dependency readiness' })
  @ApiOkResponse({ type: ReadinessResponseDto })
  public async ready(): Promise<{
    status: 'ready';
    dependencies: { database: 'up'; redis: 'up' };
  }> {
    const redis = new Redis(this.config.getOrThrow<string>('REDIS_URL'), {
      lazyConnect: true,
      connectTimeout: 2000,
      maxRetriesPerRequest: 0,
    });
    try {
      await Promise.all([
        this.prisma.$queryRaw`SELECT 1`,
        redis.connect().then(() => redis.ping()),
      ]);
      return { status: 'ready', dependencies: { database: 'up', redis: 'up' } };
    } catch {
      throw new ServiceUnavailableException({
        code: 'DEPENDENCY_UNAVAILABLE',
        message: 'A required dependency is unavailable',
      });
    } finally {
      redis.disconnect();
    }
  }
}
