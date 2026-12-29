import { OmitType, PartialType } from '@nestjs/swagger'
import { CreateUserAreaDto } from './create.user-area.dto'

/** An area stays with its team, and its builders have a route of their own. */
export class UpdateUserAreaDto extends PartialType(OmitType(CreateUserAreaDto, ['teamId', 'builders'] as const), {
	skipNullProperties: false,
}) {}
