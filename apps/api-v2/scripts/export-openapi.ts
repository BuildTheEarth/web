import { VersioningType } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { SwaggerModule } from '@nestjs/swagger'
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { AppModule } from '../src/app.module'
import { swaggerConfig } from '../src/swagger.config'

async function main() {
	delete process.env.REDIS_URL

	const app = await NestFactory.create(AppModule, { logger: ['error', 'warn'] })
	app.enableVersioning({ type: VersioningType.URI, defaultVersion: '2' })

	const document = SwaggerModule.createDocument(app, swaggerConfig)
	const target = resolve(__dirname, '..', 'openapi.json')
	writeFileSync(target, JSON.stringify(document, null, '\t') + '\n')
	console.log(`Wrote ${target}`)

	await app.close()
}

void main()
