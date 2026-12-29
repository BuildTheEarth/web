import { BadRequestException } from '@nestjs/common';
import turfArea from '@turf/area';
import { polygon } from '@turf/helpers';
import { Polygon } from 'geojson';

/**
 * An area's outline is stored as a list of `"lng, lat"` strings, the same shape v1
 * writes and `apps/worker` reads. These helpers are the only place that format
 * is interpreted.
 */

/** Smallest number of points that can describe a polygon, before closing it. */
const MIN_RING_POINTS = 3;

/** Largest size in square metres the database column can hold. */
const MAX_AREA_SIZE = 2_147_483_647;

/** A decimal number, so without the blank, hexadecimal and infinite values Number() takes. */
const DECIMAL = /^[+-]?(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?$/i;

/**
 * Parses the stored `"lng, lat"` strings into numeric positions.
 * @throws BadRequestException if a point is not two finite numbers.
 */
export function parseArea(area: string[]): [number, number][] {
	return area.map((point) => {
		const ordinates = point.split(',').map((part) => part.trim());

		if (ordinates.length !== 2 || ordinates.some((value) => !DECIMAL.test(value))) {
			throw new BadRequestException(`Invalid coordinate: ${point}. Expected "lng, lat".`);
		}

		const [lng, lat] = ordinates.map(Number);

		if (lng < -180 || lng > 180 || lat < -90 || lat > 90) {
			throw new BadRequestException(`Coordinate out of range: ${point}. Expected "lng, lat".`);
		}

		return [lng, lat];
	});
}

/**
 * Brings an outline into the shape it is stored in: `"lng, lat"` with exactly one
 * space after the comma, which is what every reader splits on, and a closed ring.
 * @throws BadRequestException if a point is not two finite numbers.
 */
export function normaliseArea(area: string[]): string[] {
	parseArea(area);

	return closeRing(
		area.map((point) =>
			point
				.split(',')
				.map((part) => part.trim())
				.join(', '),
		),
	);
}

/**
 * Repeats the first point at the end when the caller did not close the ring, so
 * the stored area is always a valid polygon.
 */
export function closeRing(area: string[]): string[] {
	if (area.length === 0 || area[0] === area[area.length - 1]) {
		return area;
	}

	return [...area, area[0]];
}

/**
 * Builds a GeoJSON polygon from a stored area.
 * @throws BadRequestException if the area cannot describe a polygon.
 */
export function toPolygon(area: string[]): Polygon {
	const ring = parseArea(closeRing(area));

	if (ring.length < MIN_RING_POINTS + 1) {
		throw new BadRequestException(`An area needs at least ${MIN_RING_POINTS} points.`);
	}

	return polygon([ring]).geometry;
}

/**
 * The centre of the area's bounding box, as a `"lng, lat"` string.
 *
 * Deliberately the bounding box centre rather than the centroid: it is what v1
 * stored and what the worker's OSM sync recomputes, so all three agree.
 */
export function areaCenter(area: string[]): string {
	const points = parseArea(area);

	if (points.length === 0) {
		throw new BadRequestException('An area needs at least one point.');
	}

	const lngs = points.map(([lng]) => lng);
	const lats = points.map(([, lat]) => lat);

	const centerLng = (Math.min(...lngs) + Math.max(...lngs)) / 2;
	const centerLat = (Math.min(...lats) + Math.max(...lats)) / 2;

	return `${centerLng}, ${centerLat}`;
}

/**
 * The size of the area in square metres, rounded to an integer because the
 * column is one.
 * @throws BadRequestException if the area is larger than the column can hold.
 */
export function areaSize(area: string[]): number {
	const size = Math.round(turfArea(toPolygon(area)));

	if (size > MAX_AREA_SIZE) {
		throw new BadRequestException('The area is too large. Expected at most 2147 square kilometres.');
	}

	return size;
}

/**
 * The polygon ring a GeoJSON feature needs, closed.
 * @returns The ring, or null if the stored area does not describe a polygon.
 */
export function toGeoJsonRing(area: string[]): [number, number][] | null {
	try {
		return toPolygon(area).coordinates[0] as [number, number][];
	} catch {
		return null;
	}
}
