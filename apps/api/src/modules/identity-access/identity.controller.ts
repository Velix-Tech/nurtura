import { Body, Controller, Get, HttpCode, Inject, Param, Post, Res, UseGuards } from '@nestjs/common';
import { AcceptInvitationRequest, type InvitationView, type MeResponse, SignInRequest } from '@nurtura/contracts';
import type { FastifyReply } from 'fastify';
import { parse } from '../../kernel/errors';
import { AuthService } from './auth.service';
import { InvitationService } from './invitation.service';
import { CurrentPrincipal, Meta, type Principal, type RequestMeta } from './request';
import { SessionGuard } from './session.guard';
import { SessionService } from './session.service';

@Controller('v1')
export class IdentityController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(InvitationService) private readonly invitations: InvitationService,
    @Inject(SessionService) private readonly sessions: SessionService,
  ) {}

  @Post('auth/sign-in')
  @HttpCode(204)
  async signIn(@Body() body: unknown, @Meta() meta: RequestMeta, @Res({ passthrough: true }) reply: FastifyReply) {
    const input = parse(SignInRequest, body);
    this.sessions.setCookie(reply, await this.auth.signIn(input.email, input.password, meta));
  }

  @Post('auth/sign-out')
  @HttpCode(204)
  @UseGuards(SessionGuard)
  async signOut(@CurrentPrincipal() principal: Principal, @Res({ passthrough: true }) reply: FastifyReply) {
    await this.sessions.revoke(principal.sessionId);
    this.sessions.clearCookie(reply);
  }

  @Get('me')
  @UseGuards(SessionGuard)
  me(@CurrentPrincipal() principal: Principal): Promise<MeResponse> {
    return this.auth.me(principal.userId);
  }

  @Get('invitations/:token')
  viewInvitation(@Param('token') token: string): Promise<InvitationView> {
    return this.invitations.view(token);
  }

  @Post('invitations/:token/accept')
  @HttpCode(204)
  async acceptInvitation(
    @Param('token') token: string,
    @Body() body: unknown,
    @Meta() meta: RequestMeta,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parse(AcceptInvitationRequest, body);
    this.sessions.setCookie(reply, await this.invitations.accept(token, input, meta));
  }
}
