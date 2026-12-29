import { ApiProperty } from '@nestjs/swagger';

export class AccessTokenResponseDto {
	@ApiProperty({ example: 'ey......' })
	access_token: string;

	@ApiProperty({ example: 86400, description: 'The number of seconds until the access token expires.' })
	expires_in: number;
}
