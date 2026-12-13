import { DocumentBuilder } from '@nestjs/swagger'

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
	.build()
