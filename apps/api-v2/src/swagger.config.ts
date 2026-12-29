import { DocumentBuilder } from '@nestjs/swagger'
import { USER_SECURITY } from './common/decorators/user-auth.decorator'

/**
 * The OpenAPI document options shared by the running API (`/v2/docs`) and the
 * `yarn ws api-v2 openapi` export script, so both describe the same API.
 */
export const swaggerConfig = new DocumentBuilder()
	.setTitle('BuildTheEarth API')
	.setDescription(
		'The BuildTheEarth API is a RESTful API that provides access to the BuildTheEarth project data and services.',
	)
	.setVersion('2.0')
	.addBearerAuth({
		type: 'http',
		name: 'Authorization',
		in: 'headers',
		scheme: 'bearer',
		bearerFormat: 'JWT',
	})
	.addBearerAuth(
		{
			type: 'http',
			scheme: 'bearer',
			bearerFormat: 'JWT',
			description: 'An access token from the BuildTheEarth login, for routes under /users/me.',
		},
		USER_SECURITY,
	)
	.build()
