import { ApiProperty } from '@nestjs/swagger'
import { IsString, Length, Matches } from 'class-validator'

export class UpdateUserDto {
	@ApiProperty({ example: 'notch', description: 'The new username. Letters, numbers and underscores only.' })
	@IsString()
	@Length(3, 25)
	@Matches(/^\w+$/, { message: 'username can only contain letters, numbers and underscores' })
	username: string
}
