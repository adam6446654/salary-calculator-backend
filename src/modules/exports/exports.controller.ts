import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';

import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { ExportResponseDto } from '../../common/http/response.dto';
import { CreateExportDto } from './exports.dto';
import { ExportsService } from './exports.service';

@ApiTags('exports')
@ApiBearerAuth()
@Controller({ path: 'exports', version: '1' })
export class ExportsController {
  public constructor(private readonly service: ExportsService) {}
  @Post()
  @ApiCreatedResponse({ type: ExportResponseDto })
  public create(@CurrentUser() user: AuthUser, @Body() body: CreateExportDto): Promise<unknown> {
    return this.service.create(
      user.id,
      body.resourceType,
      body.resourceId,
      body.format,
      body.filename,
    );
  }
  @Get(':id')
  @ApiOkResponse({ type: ExportResponseDto })
  public detail(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<unknown> {
    return this.service.detail(user.id, id);
  }
  @Get()
  @ApiOkResponse({ type: [ExportResponseDto] })
  public list(@CurrentUser() user: AuthUser): Promise<unknown> {
    return this.service.list(user.id);
  }
  @Post(':id/retry')
  @ApiCreatedResponse({ type: ExportResponseDto })
  public retry(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<unknown> {
    return this.service.retry(user.id, id);
  }
  @Get(':id/download')
  @ApiProduces('application/pdf', 'text/csv')
  @ApiOkResponse({
    description: 'Authorized export file stream',
    schema: { type: 'string', format: 'binary' },
  })
  public async download(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() response: Response,
  ): Promise<void> {
    const file = await this.service.download(user.id, id);
    response.setHeader('content-type', file.contentType);
    response.setHeader('content-disposition', `attachment; filename="${file.filename}"`);
    file.stream.pipe(response);
  }
}
