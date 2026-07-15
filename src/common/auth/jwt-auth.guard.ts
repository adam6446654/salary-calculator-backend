import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { UserRole } from '@prisma/client';
import type { Request } from 'express';

import { PrismaService } from '../database/prisma.service';
import type { AuthUser } from './auth-user';
import { IS_PUBLIC_KEY } from './public.decorator';

interface AccessClaims {
  sub: string;
  role: UserRole;
  tokenVersion: number;
  type: 'access';
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  public constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  public async canActivate(context: ExecutionContext): Promise<boolean> {
    if (
      this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
        context.getHandler(),
        context.getClass(),
      ])
    )
      return true;
    const request = context.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const token = this.bearerToken(request);
    if (!token)
      throw new UnauthorizedException({
        code: 'AUTHENTICATION_REQUIRED',
        message: 'Authentication is required',
      });
    try {
      const claims = await this.jwt.verifyAsync<AccessClaims>(token, {
        secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
      });
      if (claims.type !== 'access') throw new Error('wrong token type');
      const user = await this.prisma.user.findUnique({ where: { id: claims.sub } });
      if (!user || user.status !== 'ACTIVE' || user.tokenVersion !== claims.tokenVersion)
        throw new Error('inactive token');
      request.user = {
        id: user.id,
        email: user.email,
        role: user.role,
        emailVerified: user.emailVerifiedAt !== null,
        tokenVersion: user.tokenVersion,
      };
      return true;
    } catch {
      throw new UnauthorizedException({
        code: 'ACCESS_TOKEN_INVALID',
        message: 'The access token is invalid or expired',
      });
    }
  }

  private bearerToken(request: Request): string | null {
    const [scheme, token] = request.headers.authorization?.split(' ') ?? [];
    return scheme === 'Bearer' && token ? token : null;
  }
}
