import type { ExecutionContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { JwtAuthGuard } from './jwt-auth.guard';
import { RolesGuard } from './roles.guard';

function context(request: Record<string, unknown>): ExecutionContext {
  return {
    getHandler: () => function handler() {},
    getClass: () => class Controller {},
    switchToHttp: () => ({ getRequest: () => request, getResponse: jest.fn(), getNext: jest.fn() }),
  } as unknown as ExecutionContext;
}

describe('Authentication and role guards', () => {
  it('allows explicitly public operations without parsing a token', async () => {
    const reflector = { getAllAndOverride: jest.fn().mockReturnValue(true) };
    const jwt = { verifyAsync: jest.fn() };
    const guard = new JwtAuthGuard(
      reflector as never,
      jwt as never,
      new ConfigService(),
      {} as never,
    );

    await expect(guard.canActivate(context({ headers: {} }))).resolves.toBe(true);
    expect(jwt.verifyAsync).not.toHaveBeenCalled();
  });

  it('rejects guests from protected operations with a stable code', async () => {
    const guard = new JwtAuthGuard(
      { getAllAndOverride: jest.fn().mockReturnValue(false) } as never,
      {} as never,
      new ConfigService(),
      {} as never,
    );

    await expect(guard.canActivate(context({ headers: {} }))).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'AUTHENTICATION_REQUIRED' }),
    });
  });

  it('loads an active user and attaches only safe identity claims', async () => {
    const request: Record<string, unknown> = { headers: { authorization: 'Bearer access-token' } };
    const jwt = {
      verifyAsync: jest.fn().mockResolvedValue({
        sub: 'user-1',
        role: 'USER',
        tokenVersion: 3,
        type: 'access',
      }),
    };
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'user-1',
          email: 'user@example.test',
          role: 'USER',
          status: 'ACTIVE',
          tokenVersion: 3,
          emailVerifiedAt: new Date(),
          passwordHash: 'must-not-be-attached',
        }),
      },
    };
    const config = { getOrThrow: jest.fn().mockReturnValue('access-secret') };
    const guard = new JwtAuthGuard(
      { getAllAndOverride: jest.fn().mockReturnValue(false) } as never,
      jwt as never,
      config as never,
      prisma as never,
    );

    await expect(guard.canActivate(context(request))).resolves.toBe(true);
    expect(request.user).toEqual({
      id: 'user-1',
      email: 'user@example.test',
      role: 'USER',
      emailVerified: true,
      tokenVersion: 3,
    });
  });

  it.each([
    ['expired signature', () => Promise.reject(new Error('expired')), null],
    [
      'disabled account',
      () => Promise.resolve({ sub: 'user-1', role: 'USER', tokenVersion: 3, type: 'access' }),
      { id: 'user-1', status: 'DISABLED', tokenVersion: 3 },
    ],
    [
      'invalidated token version',
      () => Promise.resolve({ sub: 'user-1', role: 'USER', tokenVersion: 2, type: 'access' }),
      { id: 'user-1', status: 'ACTIVE', tokenVersion: 3 },
    ],
  ])('rejects an %s', async (_label, verification, storedUser) => {
    const guard = new JwtAuthGuard(
      { getAllAndOverride: jest.fn().mockReturnValue(false) } as never,
      { verifyAsync: jest.fn().mockImplementation(verification) } as never,
      { getOrThrow: jest.fn().mockReturnValue('access-secret') } as never,
      { user: { findUnique: jest.fn().mockResolvedValue(storedUser) } } as never,
    );

    await expect(
      guard.canActivate(context({ headers: { authorization: 'Bearer access-token' } })),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'ACCESS_TOKEN_INVALID' }),
    });
  });

  it('enforces admin metadata independently of authentication', () => {
    const reflector = { getAllAndOverride: jest.fn().mockReturnValue(['ADMIN']) };
    const guard = new RolesGuard(reflector as never);

    expect(() => guard.canActivate(context({ user: { role: 'USER' } }))).toThrow(
      expect.objectContaining({ response: expect.objectContaining({ code: 'ROLE_FORBIDDEN' }) }),
    );
    expect(guard.canActivate(context({ user: { role: 'ADMIN' } }))).toBe(true);
  });
});
