import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiAcceptedResponse,
  ApiBearerAuth,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';

import { CurrentUser } from '../../common/auth/current-user.decorator';
import { Public } from '../../common/auth/public.decorator';
import type { AuthUser } from '../../common/auth/auth-user';
import {
  AuthUserResponseDto,
  LoginResponseDto,
  MessageResponseDto,
  RefreshResponseDto,
  RegistrationResponseDto,
} from '../../common/http/response.dto';
import { AuthService } from './auth.service';
import {
  ChangePasswordDto,
  EmailDto,
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
  TokenDto,
} from './dto/auth.dto';

@ApiTags('auth')
@Controller({ path: 'auth', version: '1' })
export class AuthController {
  public constructor(
    private readonly service: AuthService,
    private readonly config: ConfigService,
  ) {}

  @Public()
  @Post('register')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiCreatedResponse({ type: RegistrationResponseDto })
  public register(@Body() body: RegisterDto): ReturnType<AuthService['register']> {
    return this.service.register(body.email, body.password);
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOkResponse({ type: LoginResponseDto })
  public async login(
    @Body() body: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ accessToken: string; user: AuthUser }> {
    const result = await this.service.login(body.email, body.password);
    this.setRefreshCookie(response, result.tokens.refreshToken, result.tokens.refreshExpiresAt);
    return { accessToken: result.tokens.accessToken, user: result.user };
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiCookieAuth('cookie')
  @ApiOkResponse({ type: RefreshResponseDto })
  public async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ accessToken: string }> {
    const token = this.refreshCookie(request);
    const tokens = await this.service.refresh(token);
    this.setRefreshCookie(response, tokens.refreshToken, tokens.refreshExpiresAt);
    return { accessToken: tokens.accessToken };
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiCookieAuth('cookie')
  @ApiNoContentResponse()
  public async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.service.logout(request.cookies?.refresh_token as string | undefined);
    response.clearCookie('refresh_token', { path: '/v1/auth' });
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOkResponse({ type: AuthUserResponseDto })
  public me(@CurrentUser() user: AuthUser): AuthUser {
    return user;
  }

  @Post('verify-email')
  @Public()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  public verify(@Body() body: TokenDto): Promise<void> {
    return this.service.verifyEmail(body.token);
  }

  @Post('resend-verification')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiNoContentResponse()
  public resend(@CurrentUser() user: AuthUser): Promise<void> {
    return this.service.resendVerification(user);
  }

  @Public()
  @Post('forgot-password')
  @HttpCode(HttpStatus.ACCEPTED)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Request reset; response never reveals whether the account exists' })
  @ApiAcceptedResponse({ type: MessageResponseDto })
  public async forgot(@Body() body: EmailDto): Promise<{ message: string }> {
    await this.service.forgotPassword(body.email);
    return {
      message: 'If an eligible account exists, password reset instructions have been sent.',
    };
  }

  @Public()
  @Post('reset-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  public reset(@Body() body: ResetPasswordDto): Promise<void> {
    return this.service.resetPassword(body.token, body.password);
  }

  @Post('change-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiNoContentResponse()
  public change(@CurrentUser() user: AuthUser, @Body() body: ChangePasswordDto): Promise<void> {
    return this.service.changePassword(user.id, body.currentPassword, body.newPassword);
  }

  private setRefreshCookie(response: Response, token: string, expires: Date): void {
    const secure =
      this.config.get<string>('NODE_ENV') === 'production' ||
      this.config.get<string>('COOKIE_SECURE') === 'true';
    response.cookie('refresh_token', token, {
      httpOnly: true,
      secure,
      sameSite: 'strict',
      path: '/v1/auth',
      expires,
    });
  }

  private refreshCookie(request: Request): string {
    const token = request.cookies?.refresh_token as string | undefined;
    if (!token) return '';
    return token;
  }
}
