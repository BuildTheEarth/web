import { OmitType, PartialType } from '@nestjs/swagger'
import { CreateUserAreaDto } from './create.user-area.dto'

/** An area stays with its team. */
export class UpdateUserAreaDto extends PartialType(OmitType(CreateUserAreaDto, ['teamId'] as const), {
	skipNullProperties: false,
}) {}
