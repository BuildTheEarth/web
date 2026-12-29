import { ApiProperty } from '@nestjs/swagger'

export class UserTeamDto {
	@ApiProperty({ example: '00000000-0000-0000-0000-000000000000', description: 'The unique ID of the build team.' })
	id: string

	@ApiProperty({ example: 'Build Team Name', description: 'The name of the build team.' })
	name: string

	@ApiProperty({ example: 'build-team-slug', description: 'The slug of the build team.' })
	slug: string

	@ApiProperty({ example: 'https://example.com/icon.png', description: 'The icon of the build team.' })
	icon: string

	@ApiProperty({ example: 'Country', description: 'The location of the build team.' })
	location: string

	@ApiProperty({ example: true, description: 'Whether the user is a member of the team.' })
	isMember: boolean

	@ApiProperty({ example: false, description: 'Whether the user created the team.' })
	isCreator: boolean

	@ApiProperty({
		type: [String],
		example: ['team.claims.edit'],
		description: 'The permissions the user has in this team.',
	})
	permissions: string[]

	@ApiProperty({ example: true, description: 'Whether the user can create areas for this team.' })
	canCreateAreas: boolean
}
