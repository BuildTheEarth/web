import { ApiProperty, OmitType } from '@nestjs/swagger'
import { IsUUID } from 'class-validator'
import { CreateAreaDto } from 'src/sections/areas/dto/create.area.dto'

/**
 * The fields of an area a user can set themselves. The externalId belongs to the
 * team, and the owner is always the user.
 */
export class CreateUserAreaDto extends OmitType(CreateAreaDto, ['externalId', 'owner'] as const) {
	@ApiProperty({
		example: '00000000-0000-0000-0000-000000000000',
		description: 'The ID of the build team to create the area for.',
	})
	@IsUUID()
	teamId: string
}
