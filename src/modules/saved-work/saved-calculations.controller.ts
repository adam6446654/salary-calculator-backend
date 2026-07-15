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
import { RenameDto, SaveCalculationDto, SavedListQueryDto } from './dto/saved-work.dto';
import { SavedCalculationsService } from './saved-calculations.service';

@ApiTags('saved-calculations')
@ApiBearerAuth()
@Controller({ path: 'saved-calculations', version: '1' })
export class SavedCalculationsController {
  public constructor(private readonly service: SavedCalculationsService) {}

  @Post()
  @ApiCreatedResponse({ type: SavedResourceResponseDto })
  public create(@CurrentUser() user: AuthUser, @Body() body: SaveCalculationDto): Promise<unknown> {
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
    return this.service.detail(user.id, id, user.role === 'ADMIN');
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
