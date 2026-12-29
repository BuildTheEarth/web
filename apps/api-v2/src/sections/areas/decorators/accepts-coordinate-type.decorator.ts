import { applyDecorators, UseInterceptors } from '@nestjs/common'
import { ApiQuery } from '@nestjs/swagger'
import { CoordinateTypeInterceptor } from '../interceptors/coordinate-type.interceptor'
import { CoordinateType } from '../util/coordinates'

const COORD_TYPE_DESCRIPTION =
	'The format of the sent area. string: "lng, lat; lng, lat". object: [{lat, lng}] or [{lat, lon}]. stringarray: ["lng, lat"]. array: [["lng", "lat"]]. numberarray: [[lng, lat]]. The reverse variants name the latitude first. Defaults to stringarray, which is also what responses use.'

/** Lets a route take its outline in any of the formats v1 accepted. */
export const AcceptsCoordinateType = () =>
	applyDecorators(
		UseInterceptors(CoordinateTypeInterceptor),
		ApiQuery({
			name: 'coordType',
			required: false,
			enum: CoordinateType,
			description: COORD_TYPE_DESCRIPTION,
		}),
	)
