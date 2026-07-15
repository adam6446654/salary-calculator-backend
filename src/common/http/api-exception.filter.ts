import {
  ArgumentsHost,
  BadRequestException,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Logger } from 'nestjs-pino';
import { Prisma } from '@prisma/client';

import { InvalidCalculationInputError } from '../../modules/calculation/calculation-errors';
import { ExchangeRateUnavailableError } from '../../modules/currency/currency-errors';
import {
  InvalidTaxDatasetError,
  TaxDatasetNotFoundError,
} from '../../modules/tax-engine/tax-errors';

interface ErrorPayload {
  statusCode: number;
  code: string;
  message: string;
  correlationId: string;
  path: string;
  timestamp: string;
  errors?: Array<{ field: string; message: string }>;
}

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  public constructor(private readonly logger: Logger) {}

  public catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const response = context.getResponse<Response>();
    const request = context.getRequest<Request>();
    const correlationId = String(request.headers['x-correlation-id'] ?? 'unknown');
    const { status, code, message, errors } = this.mapException(exception);
    const payload: ErrorPayload = {
      statusCode: status,
      code,
      message,
      correlationId,
      path: request.originalUrl,
      timestamp: new Date().toISOString(),
      ...(errors ? { errors } : {}),
    };
    if (status >= 500)
      this.logger.error(
        { err: exception, correlationId, path: request.originalUrl },
        'request_failed',
      );
    response.status(status).json(payload);
  }

  private mapException(exception: unknown): {
    status: number;
    code: string;
    message: string;
    errors?: Array<{ field: string; message: string }>;
  } {
    if (exception instanceof InvalidCalculationInputError) {
      return {
        status: 422,
        code: 'CALCULATION_INPUT_INVALID',
        message: exception.message,
        errors: [{ field: exception.field, message: exception.message }],
      };
    }
    if (exception instanceof TaxDatasetNotFoundError)
      return {
        status: 404,
        code: 'TAX_DATASET_NOT_FOUND',
        message: 'Unsupported country or tax year',
      };
    if (exception instanceof InvalidTaxDatasetError)
      return {
        status: 422,
        code: 'TAX_DATASET_INVALID',
        message: 'The selected tax dataset cannot be calculated safely',
      };
    if (exception instanceof ExchangeRateUnavailableError)
      return { status: 422, code: 'EXCHANGE_RATE_UNAVAILABLE', message: exception.message };
    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2002')
        return {
          status: HttpStatus.CONFLICT,
          code: 'RESOURCE_CONFLICT',
          message: 'A resource with these unique values already exists',
        };
      if (exception.code === 'P2003')
        return {
          status: HttpStatus.CONFLICT,
          code: 'RELATION_CONFLICT',
          message: 'The resource is still referenced and cannot be changed',
        };
      if (exception.code === 'P2025')
        return {
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'The requested resource was not found',
        };
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      if (
        exception instanceof BadRequestException &&
        typeof body === 'object' &&
        body !== null &&
        'message' in body &&
        Array.isArray(body.message)
      ) {
        const messages = body.message.filter((item): item is string => typeof item === 'string');
        return {
          status,
          code: 'VALIDATION_FAILED',
          message: 'Request validation failed',
          errors: messages.map((item) => ({
            field: item.split(' ')[0] ?? 'request',
            message: item,
          })),
        };
      }
      if (typeof body === 'object' && body !== null) {
        const code = 'code' in body && typeof body.code === 'string' ? body.code : `HTTP_${status}`;
        const message =
          'message' in body && typeof body.message === 'string' ? body.message : exception.message;
        return { status, code, message };
      }
      return { status, code: `HTTP_${status}`, message: exception.message };
    }
    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred',
    };
  }
}
