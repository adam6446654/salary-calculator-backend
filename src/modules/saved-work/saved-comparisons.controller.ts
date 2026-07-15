import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';

import { CurrentUser } from '../../common/auth/current-user.decorator';
import type { AuthUser } from '../../common/auth/auth-user';
import {
  SavedResourceListResponseDto,
  SavedResourceResponseDto,
} from '../../common/http/response.dto';
import { RenameDto, SaveComparisonDto, SavedListQueryDto } from './dto/saved-work.dto';
import { SavedComparisonsService } from './saved-comparisons.service';

@ApiTags('saved-comparisons')
@ApiBearerAuth()
@Controller({ path: 'saved-comparisons', version: '1' })
export class SavedComparisonsController {
  public constructor(private readonly service: SavedComparisonsService) {}

  @Post()
  @ApiCreatedResponse({ type: SavedResourceResponseDto })
  public create(@CurrentUser() user: AuthUser, @Body() body: SaveComparisonDto): Promise<unknown> {
    return this.service.create(user.id, body.label, body.input);
  }

  @Get()
  @ApiOkResponse({ type: SavedResourceListResponseDto })
  public list(@CurrentUser() user: AuthUser, @Query() query: SavedListQueryDto): Promise<unknown> {
    return this.service.list(user.id, query);
  }

  @Get(':id')
  @ApiOkResponse({ type: SavedResourceResponseDto })
  public detail(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<unknown> {
    return this.service.detail(user.id, id);
  }

  @Patch(':id')
  @ApiOkResponse({ type: SavedResourceResponseDto })
  public rename(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: RenameDto,
  ): Promise<unknown> {
    return this.service.rename(user.id, id, body.label);
  }

  @Post(':id/recalculate')
  @ApiCreatedResponse({ type: SavedResourceResponseDto })
  public recalculate(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<unknown> {
    return this.service.recalculate(user.id, id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  public remove(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.service.remove(user.id, id, user.role === 'ADMIN');
  }
}
