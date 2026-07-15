import { BadRequestException, type ArgumentsHost } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { ApiExceptionFilter } from './api-exception.filter';

function setup() {
  const response = {
    status: jest.fn(),
    json: jest.fn(),
  };
  response.status.mockReturnValue(response);
  const request = {
    headers: { 'x-correlation-id': 'correlation-1' },
    originalUrl: '/v1/example',
  };
  const host = {
    switchToHttp: () => ({ getResponse: () => response, getRequest: () => request }),
  } as unknown as ArgumentsHost;
  const logger = { error: jest.fn() };
  return { filter: new ApiExceptionFilter(logger as never), logger, response, host };
}

describe('ApiExceptionFilter', () => {
  it('retains field-level validation errors in the stable envelope', () => {
    const { filter, response, host } = setup();

    filter.catch(new BadRequestException(['salary must match the decimal format']), host);

    expect(response.status).toHaveBeenCalledWith(400);
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'VALIDATION_FAILED',
        correlationId: 'correlation-1',
        errors: [{ field: 'salary', message: 'salary must match the decimal format' }],
      }),
    );
  });

  it('maps database uniqueness conflicts without exposing table or index metadata', () => {
    const { filter, response, host } = setup();
    const error = new Prisma.PrismaClientKnownRequestError('sensitive database details', {
      code: 'P2002',
      clientVersion: '6.19.3',
      meta: { target: 'users_email_key' },
    });

    filter.catch(error, host);

    expect(response.status).toHaveBeenCalledWith(409);
    const payload = response.json.mock.calls[0]?.[0];
    expect(payload).toEqual(
      expect.objectContaining({
        code: 'RESOURCE_CONFLICT',
        message: 'A resource with these unique values already exists',
      }),
    );
    expect(JSON.stringify(payload)).not.toContain('users_email_key');
    expect(JSON.stringify(payload)).not.toContain('sensitive database details');
  });

  it('returns a safe internal error while preserving diagnostics only in structured logs', () => {
    const { filter, logger, response, host } = setup();
    const error = new Error('private implementation detail');

    filter.catch(error, host);

    expect(response.status).toHaveBeenCalledWith(500);
    const payload = response.json.mock.calls[0]?.[0];
    expect(payload).toEqual(
      expect.objectContaining({ code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' }),
    );
    expect(JSON.stringify(payload)).not.toContain(error.message);
    expect(logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ err: error, correlationId: 'correlation-1' }),
      'request_failed',
    );
  });
});
