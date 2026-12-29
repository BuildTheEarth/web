import { ApiProperty } from '@nestjs/swagger';

export class BuildTeamProfileDto {
	@ApiProperty({ example: '00000000-0000-0000-0000-000000000000' })
	sub: string;

	@ApiProperty({ example: '00000000-0000-0000-0000-000000000000' })
	id: string;

	@ApiProperty({ example: 'example-slug' })
	slug: string;

	@ApiProperty({ example: 1700000000 })
	iat: number;

	@ApiProperty({ example: 1700003600, description: 'When the access token expires, as a Unix timestamp.' })
	exp: number;

	iss: 'api';
}
