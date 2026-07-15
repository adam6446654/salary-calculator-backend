import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { UserRole } from '@prisma/client';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';

import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { Roles } from '../../common/auth/roles.decorator';
import {
  AdminOverviewResponseDto,
  AdminRecordResponseDto,
  CsvImportAppliedResponseDto,
  CsvImportResponseDto,
  PaginatedAdminResponseDto,
} from '../../common/http/response.dto';
import { AdminService } from './admin.service';
import {
  AdminUserListQueryDto,
  AuditLogQueryDto,
  CountryDto,
  DatasetStatusDto,
  DeductionRuleDto,
  ManageUserDto,
  TaxBracketDto,
  TaxYearDto,
  UpdateCountryDto,
  UpdateDeductionRuleDto,
  UpdateTaxBracketDto,
  UpdateTaxYearDto,
} from './admin.dto';
import { TaxImportService } from './tax-import.service';

@ApiTags('admin')
@ApiBearerAuth()
@Roles(UserRole.ADMIN)
@Controller({ path: 'admin', version: '1' })
export class AdminController {
  public constructor(
    private readonly service: AdminService,
    private readonly imports: TaxImportService,
  ) {}

  @Get('overview')
  @ApiOkResponse({ type: AdminOverviewResponseDto })
  public overview(): Promise<unknown> {
    return this.service.overview();
  }
  @Get('countries')
  @ApiOkResponse({ type: [AdminRecordResponseDto] })
  public countries(): Promise<unknown> {
    return this.service.countries();
  }
  @Post('countries')
  @ApiCreatedResponse({ type: AdminRecordResponseDto })
  public createCountry(
    @CurrentUser() user: AuthUser,
    @Headers('x-correlation-id') correlationId: string,
    @Body() body: CountryDto,
  ): Promise<unknown> {
    return this.service.createCountry(body, { actorId: user.id, correlationId });
  }
  @Patch('countries/:code')
  @ApiOkResponse({ type: AdminRecordResponseDto })
  public updateCountry(
    @CurrentUser() user: AuthUser,
    @Headers('x-correlation-id') correlationId: string,
    @Param('code') code: string,
    @Body() body: UpdateCountryDto,
  ): Promise<unknown> {
    return this.service.updateCountry(code.toUpperCase(), body, {
      actorId: user.id,
      correlationId,
    });
  }

  @Get('tax-years')
  @ApiOkResponse({ type: [AdminRecordResponseDto] })
  public taxYears(@Query('countryCode') countryCode?: string): Promise<unknown> {
    return this.service.taxYears(countryCode);
  }
  @Post('tax-years')
  @ApiCreatedResponse({ type: AdminRecordResponseDto })
  public createTaxYear(
    @CurrentUser() user: AuthUser,
    @Headers('x-correlation-id') correlationId: string,
    @Body() body: TaxYearDto,
  ): Promise<unknown> {
    return this.service.createTaxYear(body, { actorId: user.id, correlationId });
  }
  @Patch('tax-years/:id')
  @ApiOkResponse({ type: AdminRecordResponseDto })
  public updateTaxYear(
    @CurrentUser() user: AuthUser,
    @Headers('x-correlation-id') correlationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateTaxYearDto,
  ): Promise<unknown> {
    return this.service.updateTaxYear(id, body, { actorId: user.id, correlationId });
  }
  @Post('tax-years/:id/duplicate')
  @ApiCreatedResponse({ type: AdminRecordResponseDto })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['year'],
      properties: { year: { type: 'integer', minimum: 1900, maximum: 2200, example: 2027 } },
      additionalProperties: false,
    },
  })
  public duplicateTaxYear(
    @CurrentUser() user: AuthUser,
    @Headers('x-correlation-id') correlationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body('year', ParseIntPipe) year: number,
  ): Promise<unknown> {
    return this.service.duplicateTaxYear(id, year, { actorId: user.id, correlationId });
  }
  @Patch('tax-years/:id/status')
  @ApiOkResponse({ type: AdminRecordResponseDto })
  public status(
    @CurrentUser() user: AuthUser,
    @Headers('x-correlation-id') correlationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: DatasetStatusDto,
  ): Promise<unknown> {
    return this.service.changeDatasetStatus(id, body.status, { actorId: user.id, correlationId });
  }

  @Post('tax-years/:id/tax-brackets')
  @ApiCreatedResponse({ type: AdminRecordResponseDto })
  public bracket(
    @CurrentUser() user: AuthUser,
    @Headers('x-correlation-id') correlationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: TaxBracketDto,
  ): Promise<unknown> {
    return this.service.addBracket(id, body, { actorId: user.id, correlationId });
  }
  @Post('tax-years/:id/deduction-rules')
  @ApiCreatedResponse({ type: AdminRecordResponseDto })
  public deduction(
    @CurrentUser() user: AuthUser,
    @Headers('x-correlation-id') correlationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: DeductionRuleDto,
  ): Promise<unknown> {
    return this.service.addDeduction(id, body, { actorId: user.id, correlationId });
  }
  @Patch('tax-brackets/:id')
  @ApiOkResponse({ type: AdminRecordResponseDto })
  public updateBracket(
    @CurrentUser() user: AuthUser,
    @Headers('x-correlation-id') correlationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateTaxBracketDto,
  ): Promise<unknown> {
    return this.service.updateBracket(id, body, { actorId: user.id, correlationId });
  }
  @Delete('tax-brackets/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  public deleteBracket(
    @CurrentUser() user: AuthUser,
    @Headers('x-correlation-id') correlationId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.service.deleteBracket(id, { actorId: user.id, correlationId });
  }
  @Patch('deduction-rules/:id')
  @ApiOkResponse({ type: AdminRecordResponseDto })
  public updateDeduction(
    @CurrentUser() user: AuthUser,
    @Headers('x-correlation-id') correlationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateDeductionRuleDto,
  ): Promise<unknown> {
    return this.service.updateDeduction(id, body, { actorId: user.id, correlationId });
  }
  @Delete('deduction-rules/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  public deleteDeduction(
    @CurrentUser() user: AuthUser,
    @Headers('x-correlation-id') correlationId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.service.deleteDeduction(id, { actorId: user.id, correlationId });
  }

  @Get('users')
  @ApiOkResponse({ type: PaginatedAdminResponseDto })
  public users(@Query() query: AdminUserListQueryDto): Promise<unknown> {
    return this.service.users(query.page, query.pageSize, {
      search: query.search,
      role: query.role,
      status: query.status,
    });
  }
  @Patch('users/:id')
  @ApiOkResponse({ type: AdminRecordResponseDto })
  public manageUser(
    @CurrentUser() user: AuthUser,
    @Headers('x-correlation-id') correlationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ManageUserDto,
  ): Promise<unknown> {
    return this.service.manageUser(id, user.id, body, correlationId);
  }
  @Get('audit-logs')
  @ApiOkResponse({ type: PaginatedAdminResponseDto })
  public audit(@Query() query: AuditLogQueryDto): Promise<unknown> {
    return this.service.auditLogs(query.page, query.pageSize, {
      action: query.action,
      entityType: query.entityType,
      countryCode: query.countryCode,
      taxYear: query.taxYear,
    });
  }

  @Post('tax-imports/preview')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
      additionalProperties: false,
    },
  })
  @ApiCreatedResponse({ type: CsvImportResponseDto })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 1_048_576, files: 1 },
    }),
  )
  public previewImport(@UploadedFile() file: Express.Multer.File): unknown {
    return this.imports.preview(file);
  }

  @Post('tax-imports/:taxYearId')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
      additionalProperties: false,
    },
  })
  @ApiCreatedResponse({ type: CsvImportAppliedResponseDto })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 1_048_576, files: 1 },
    }),
  )
  public importCsv(
    @CurrentUser() user: AuthUser,
    @Headers('x-correlation-id') correlationId: string,
    @Param('taxYearId', ParseUUIDPipe) taxYearId: string,
    @UploadedFile() file: Express.Multer.File,
  ): Promise<unknown> {
    return this.imports.import(file, taxYearId, user.id, correlationId);
  }
}
