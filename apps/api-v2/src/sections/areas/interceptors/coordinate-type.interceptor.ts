import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common'
import { Request } from 'express'
import { CoordinateType, parseCoordinateType, toStoredArea } from '../util/coordinates'

/**
 * Rewrites the `area` of the request body from the format named by the
 * `coordType` query parameter to the stored one.
 *
 * An interceptor rather than a pipe, because it has to run before the global
 * ValidationPipe: the DTOs only know the stored format, and would reject every
 * other one before a pipe on the handler got to see it.
 */
@Injectable()
export class CoordinateTypeInterceptor implements NestInterceptor {
	intercept(context: ExecutionContext, next: CallHandler) {
		const request = context.switchToHttp().getRequest<Request>()
		const type = parseCoordinateType(request.query.coordType)

		// The default already is the stored format, so the DTO can validate it as is.
		if (type !== CoordinateType.StringArray) {
			const body: unknown = request.body

			// A bulk import sends a list of areas, the other routes a single one.
			for (const entry of Array.isArray(body) ? (body as unknown[]) : [body]) {
				this.convert(entry, type)
			}
		}

		return next.handle()
	}

	private convert(entry: unknown, type: CoordinateType) {
		if (typeof entry !== 'object' || entry === null) {
			return
		}

		const target = entry as { area?: unknown }

		// Whether an area is required is up to the DTO.
		if (target.area !== undefined && target.area !== null) {
			target.area = toStoredArea(target.area, type)
		}
	}
}
