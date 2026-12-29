import { Global, Module } from '@nestjs/common'
import { KeycloakTokenService } from './keycloak-token.service'

/**
 * Global, because UserAuthGuard needs it in every module that has routes for users.
 */
@Global()
@Module({
	providers: [KeycloakTokenService],
	exports: [KeycloakTokenService],
})
export class KeycloakModule {}
