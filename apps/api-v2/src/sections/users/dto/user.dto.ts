import { ApiProperty } from '@nestjs/swagger'

export class UserDto {
	@ApiProperty({ example: '00000000-0000-0000-0000-000000000000', description: 'The unique ID of the user.' })
	id: string

	@ApiProperty({ example: '00000000-0000-0000-0000-000000000000', description: 'The Keycloak ID of the user.' })
	ssoId: string

	@ApiProperty({
		type: String,
		example: '123456789012345678',
		nullable: true,
		description: 'The Discord ID of the user.',
	})
	discordId: string | null

	@ApiProperty({ type: String, example: 'notch', nullable: true, description: 'The username of the user.' })
	username: string | null

	@ApiProperty({
		type: String,
		example: 'Notch',
		nullable: true,
		description: 'The Minecraft name of the user. Not verified, so it does not prove who someone is in game.',
	})
	minecraft: string | null

	@ApiProperty({
		type: String,
		example: 'https://example.com/avatar.png',
		nullable: true,
		description: 'The avatar of the user.',
	})
	avatar: string | null
}
