import { Global, Module } from '@nestjs/common'
import { KeycloakAdminService } from './keycloak-admin.service'
import { KeycloakTokenService } from './keycloak-token.service'

/**
 * Global, because UserAuthGuard needs it in every module that has routes for users.
 */
@Global()
@Module({
	providers: [KeycloakTokenService, KeycloakAdminService],
	exports: [KeycloakTokenService, KeycloakAdminService],
})
export class KeycloakModule {}
