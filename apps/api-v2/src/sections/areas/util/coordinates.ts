import { BadRequestException } from '@nestjs/common'

/**
 * The shapes a caller can send an outline in, named by the `coordType` query
 * parameter. The names and their meaning are the ones v1 used.
 */
export enum CoordinateType {
	/** `"lng, lat; lng, lat; lng, lat"` */
	String = 'string',
	/** `"lat, lng; lat, lng; lat, lng"` */
	StringReverse = 'stringreverse',
	/** `[{ lat, lng }]` or `[{ lat, lon }]` */
	Object = 'object',
	/** `["lng, lat", ...]`, the stored form */
	StringArray = 'stringarray',
	/** `["lat, lng", ...]` */
	StringArrayReverse = 'stringarrayreverse',
	/** `[["lng", "lat"], ...]` */
	Array = 'array',
	/** `[["lat", "lng"], ...]` */
	ArrayReverse = 'arrayreverse',
	/** `[[lng, lat], ...]` */
	NumberArray = 'numberarray',
	/** `[[lat, lng], ...]` */
	NumberArrayReverse = 'numberarrayreverse',
}

/** The types whose points name the latitude first. */
const LATITUDE_FIRST = [
	CoordinateType.StringReverse,
	CoordinateType.StringArrayReverse,
	CoordinateType.ArrayReverse,
	CoordinateType.NumberArrayReverse,
]

/**
 * Reads the `coordType` query parameter.
 * @throws BadRequestException if it names no known type.
 */
export function parseCoordinateType(value: unknown): CoordinateType {
	if (value === undefined) {
		return CoordinateType.StringArray
	}

	const type = Object.values(CoordinateType).find((known) => known === value)

	if (!type) {
		throw new BadRequestException(`Unknown coordType. Expected one of: ${Object.values(CoordinateType).join(', ')}`)
	}

	return type
}

/**
 * Converts an outline from the given type to the stored `["lng, lat", ...]` form.
 * @throws BadRequestException if the outline does not have the shape the type describes.
 */
export function toStoredArea(area: unknown, type: CoordinateType): string[] {
	return splitPoints(area, type).map((point) => {
		const [first, second] = readPoint(point, type)

		return LATITUDE_FIRST.includes(type) ? `${second}, ${first}` : `${first}, ${second}`
	})
}

/** Splits an outline into its points, still in the shape the caller sent them in. */
function splitPoints(area: unknown, type: CoordinateType): unknown[] {
	if (type === CoordinateType.String || type === CoordinateType.StringReverse) {
		if (typeof area !== 'string') {
			throw invalidArea(type)
		}

		// A trailing semicolon closes the last point rather than starting an empty one.
		return area.trim().replace(/;$/, '').split(';')
	}

	if (!Array.isArray(area)) {
		throw invalidArea(type)
	}

	return area
}

/** Reads the two ordinates of a point in the order the caller sent them. */
function readPoint(point: unknown, type: CoordinateType): [string, string] {
	switch (type) {
		case CoordinateType.String:
		case CoordinateType.StringReverse:
		case CoordinateType.StringArray:
		case CoordinateType.StringArrayReverse:
			if (typeof point !== 'string') {
				throw invalidArea(type)
			}

			return readPair(point.split(','), type)
		case CoordinateType.Object: {
			if (typeof point !== 'object' || point === null) {
				throw invalidArea(type)
			}

			const { lat, lng, lon } = point as Record<string, unknown>

			return readPair([lng ?? lon, lat], type)
		}
		default:
			if (!Array.isArray(point)) {
				throw invalidArea(type)
			}

			return readPair(point, type)
	}
}

function readPair(pair: unknown[], type: CoordinateType): [string, string] {
	if (pair.length !== 2) {
		throw invalidArea(type)
	}

	return [readOrdinate(pair[0], type), readOrdinate(pair[1], type)]
}

/** Accepts a number or a numeric string, since callers mix the two up freely. */
function readOrdinate(value: unknown, type: CoordinateType): string {
	const text = typeof value === 'number' ? String(value) : typeof value === 'string' ? value.trim() : ''

	if (text === '' || !Number.isFinite(Number(text))) {
		throw invalidArea(type)
	}

	return text
}

function invalidArea(type: CoordinateType) {
	return new BadRequestException(`area does not match the coordType "${type}"`)
}
