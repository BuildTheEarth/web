import { AuthenticatedUser } from 'src/common/decorators/current-user.decorator';
import { BuildTeamProfileDto } from 'src/sections/auth/dto/buildTeamProfile.dto';

declare global {
	namespace Express {
		interface Request {
			/** The team a team token belongs to. */
			token: BuildTeamProfileDto;
			/** The user a user token belongs to, only set on routes with UserAuth. */
			user?: AuthenticatedUser;
		}
	}
}
