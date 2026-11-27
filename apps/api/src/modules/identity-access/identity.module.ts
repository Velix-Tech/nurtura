import { Module } from '@nestjs/common';
import { AuthService } from './auth.service';
import { IdentityController } from './identity.controller';
import { InvitationService } from './invitation.service';
import { SessionGuard } from './session.guard';
import { SessionService } from './session.service';

@Module({
  controllers: [IdentityController],
  providers: [AuthService, InvitationService, SessionService, SessionGuard],
  exports: [SessionService, SessionGuard],
})
export class IdentityAccessModule {}
