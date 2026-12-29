import { applyDecorators, SetMetadata, UseGuards } from '@nestjs/common'
import { ApiBearerAuth } from '@nestjs/swagger'
import { USER_SCOPES_KEY, UserAuthGuard, UserScope } from '../guards/user-auth.guard'
import { ApiErrorResponse } from './api-response.decorator'
import { SkipAuth } from './skip-auth.decorator'

/** The name of the user login in the OpenAPI document. */
export const USER_SECURITY = 'user'

/**
 * Marks a route as one for users instead of teams. It takes a Keycloak access
 * token, which has to contain every given scope.
 *
 * @example
 *
 * @Get('users/me')
 * @UserAuth('profile:read')
 * getProfile(@CurrentUser() user: AuthenticatedUser) {}
 */
export const UserAuth = (...scopes: [UserScope, ...UserScope[]]) =>
	applyDecorators(
		SetMetadata(USER_SCOPES_KEY, scopes),
		// Only skips the check for a team token, UserAuthGuard replaces it.
		SkipAuth(),
		UseGuards(UserAuthGuard),
		ApiBearerAuth(USER_SECURITY),
		ApiErrorResponse({ status: 401, description: 'Unauthorized' }),
		ApiErrorResponse({
			status: 403,
			description: `Forbidden. The access token needs the scope ${scopes.join(', ')}, and the user a BuildTheEarth profile.`,
		}),
	)
