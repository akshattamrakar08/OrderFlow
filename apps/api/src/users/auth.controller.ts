import { Body, Controller, HttpCode, HttpStatus, Post, Req, Res } from '@nestjs/common';
import { ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { LoginRequestDto } from './dto/login.request.dto';
import { SessionResponseDto } from './dto/session.response.dto';
import { AUTH_ROUTE } from './enums/auth.enum';
import { SessionCookies } from './session-cookies.service';

/**
 * Sign-in for every kind of user. All three routes are PUBLIC in the access rules because they
 * work from the cookies themselves: login has no session yet, refresh is used when the access
 * cookie has expired, and logout must work with an expired session. Cookies are the only place
 * tokens travel: they are set here and read by `AccessMiddleware`; they are never in a body.
 */
@ApiTags('auth')
@Controller(AUTH_ROUTE.BASE)
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly cookies: SessionCookies,
  ) {}

  @Post(AUTH_ROUTE.LOGIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sign in; sets the session cookies' })
  @ApiOkResponse({ type: SessionResponseDto })
  async login(
    @Body() body: LoginRequestDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SessionResponseDto> {
    const { tokens } = await this.authService.login(body.identifier, body.password);
    this.cookies.set(response, tokens);
    return Object.assign(new SessionResponseDto(), { expiresInSeconds: tokens.expiresInSeconds });
  }

  @Post(AUTH_ROUTE.REFRESH)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get a new access cookie from the refresh cookie' })
  @ApiOkResponse({ type: SessionResponseDto })
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SessionResponseDto> {
    const tokens = await this.authService.refresh(this.cookies.readRefreshToken(request));
    this.cookies.set(response, tokens);
    return Object.assign(new SessionResponseDto(), { expiresInSeconds: tokens.expiresInSeconds });
  }

  @Post(AUTH_ROUTE.LOGOUT)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Sign out everywhere and clear the session cookies' })
  @ApiNoContentResponse()
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.authService.logout(
      this.cookies.readAccessToken(request),
      this.cookies.readRefreshToken(request),
    );
    this.cookies.clear(response);
  }
}
