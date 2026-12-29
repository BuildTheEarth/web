import { ValidationPipe, VersioningType } from '@nestjs/common'
import { HttpAdapterHost, NestFactory } from '@nestjs/core'
import { NestExpressApplication } from '@nestjs/platform-express'
import { SwaggerModule } from '@nestjs/swagger'
import helmet from 'helmet'
import { AppModule } from './app.module'
import { ExceptionsFilter } from './common/interceptors/error.interceptor'
import { ResponseInterceptor } from './common/interceptors/response.interceptor'
import { swaggerConfig } from './swagger.config'

/**
 * Largest JSON body the API accepts. The default of 100 kB is less than a bulk
 * import of detailed outlines takes up.
 */
const MAX_JSON_BODY = '5mb'

export async function bootstrap() {
	const app = await NestFactory.create<NestExpressApplication>(AppModule)
	const { httpAdapter } = app.get(HttpAdapterHost)

	app.enableShutdownHooks()
	app.useBodyParser('json', { limit: MAX_JSON_BODY })
	app.enableCors()
	app.use(helmet())

	app.enableVersioning({
		type: VersioningType.URI,
		defaultVersion: '2',
	})

	app.useGlobalPipes(
		new ValidationPipe({
			whitelist: true,
			forbidNonWhitelisted: true,
			transform: true,
			transformOptions: {
				enableImplicitConversion: true,
			},
		}),
	)

	app.useGlobalFilters(new ExceptionsFilter(httpAdapter))
	app.useGlobalInterceptors(new ResponseInterceptor())

	const documentFactory = () => SwaggerModule.createDocument(app, swaggerConfig)

	SwaggerModule.setup('/v2/docs', app, documentFactory, {
		jsonDocumentUrl: '/v2/docs.json',
		yamlDocumentUrl: '/v2/docs.yaml',
	})

	await app.listen(process.env.PORT ?? 8080)
}

if (require.main === module) {
	bootstrap()
}
