import { Job } from 'bullmq'
import { z } from 'zod'
import { BaseTask } from '../base.task'

const syncClaimOsmPayloadSchema = z.object({
	claimId: z.string().min(1),
	/** Leaves the building count alone, because whoever queued the job supplied it. */
	keepBuildings: z.boolean().optional(),
})

type SyncClaimOsmPayload = z.infer<typeof syncClaimOsmPayloadSchema>

/**
 * Calculates the bounding box center of a set of coordinate strings in "lng, lat" format.
 * Returns the center in "lng, lat" format.
 */
function calculateCenter(area: string[]): string {
	let minLng = Infinity
	let maxLng = -Infinity
	let minLat = Infinity
	let maxLat = -Infinity

	for (const point of area) {
		const parts = point.split(', ')
		if (parts.length < 2) continue
		const lng = parseFloat(parts[0])
		const lat = parseFloat(parts[1])

		if (isNaN(lng) || isNaN(lat)) continue

		if (lng < minLng) minLng = lng
		if (lng > maxLng) maxLng = lng
		if (lat < minLat) minLat = lat
		if (lat > maxLat) maxLat = lat
	}

	const centerLng = (minLng + maxLng) / 2
	const centerLat = (minLat + maxLat) / 2
	return `${centerLng}, ${centerLat}`
}

/**
 * Converts a list of coordinates to a format suitable for Overpass API poly parameter.
 * Coordinates are space-separated: "lat1 lon1 lat2 lon2 ..."
 */
function toOverpassPolygon(coords: string[]): string {
	return coords
		.map((c) => {
			const parts = c.split(', ')
			// coords are in "lng, lat" format, Overpass poly wants "lat lon"
			return `${parts[1]} ${parts[0]}`
		})
		.join(' ')
}

const OVERPASS_ENDPOINTS = [
	process.env.OVERPASS_URL,
	'https://overpass-api.de/api/interpreter',
	'https://overpass.kumi.systems/api/interpreter',
	'https://overpass.openstreetmap.fr/api/interpreter',
	'https://overpass.osm.ch/api/interpreter',
	'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
].filter((url): url is string => Boolean(url && url.trim().length > 0))

/**
 * Worker task to update a claim's building count and geocoding details in the background.
 * @summary Synchronize Claim OSM & Building Details
 */
export class SyncClaimOsmTask extends BaseTask<typeof syncClaimOsmPayloadSchema> {
	readonly name = 'SYNC_CLAIM_OSM'
	readonly schema = syncClaimOsmPayloadSchema

	private static readonly MIN_INTERVAL_MS = 1500 // 1.5s spacing between external OSM calls
	private static nextRequestAt = 0

	private static async pace(): Promise<void> {
		const now = Date.now()
		const waitMs = Math.max(0, SyncClaimOsmTask.nextRequestAt - now)
		SyncClaimOsmTask.nextRequestAt = Math.max(now, SyncClaimOsmTask.nextRequestAt) + SyncClaimOsmTask.MIN_INTERVAL_MS
		if (waitMs > 0) {
			await new Promise((resolve) => setTimeout(resolve, waitMs))
		}
	}

	async execute(data: SyncClaimOsmPayload, job: Job) {
		const { claimId, keepBuildings } = data

		this.logger.debug(`Starting OSM and details sync for claim: ${claimId}`)

		const claim = await this.prisma.claim.findUnique({
			where: { id: claimId },
		})

		if (!claim) {
			this.logger.warn(`Claim not found: ${claimId}`)
			return
		}

		if (!claim.area || claim.area.length === 0) {
			this.logger.warn(`Claim has no area geometry defined: ${claimId}`)
			return
		}

		// 1. Calculate center coordinates (lng, lat)
		const center = calculateCenter(claim.area)
		this.logger.debug(`Calculated center for claim ${claimId}: ${center}`)

		// 2. Fetch building count from Overpass API (with endpoint fallbacks), unless the count was supplied
		let buildings = claim.buildings ?? 0
		let overpassSuccess = false
		let lastOverpassError: Error | null = null

		const polygon = toOverpassPolygon(claim.area)
		const overpassQuery = `[out:json][timeout:25];
(
  node["building"]["building"!~"grandstand"]["building"!~"roof"]["building"!~"garage"]["building"!~"hut"]["building"!~"shed"](poly: "${polygon}");
  way["building"]["building"!~"grandstand"]["building"!~"roof"]["building"!~"garage"]["building"!~"hut"]["building"!~"shed"](poly: "${polygon}");
  relation["building"]["building"!~"grandstand"]["building"!~"roof"]["building"!~"garage"]["building"!~"hut"]["building"!~"shed"](poly: "${polygon}");
);
out count;`

		for (const overpassUrl of keepBuildings ? [] : OVERPASS_ENDPOINTS) {
			try {
				await SyncClaimOsmTask.pace()
				this.logger.debug(`Attempting Overpass query via ${overpassUrl}`)

				const params = new URLSearchParams()
				params.append('data', overpassQuery)

				const res = await fetch(overpassUrl, {
					method: 'POST',
					headers: {
						'Content-Type': 'application/x-www-form-urlencoded',
						'User-Agent': 'BuildTheEarth/1.0 (contact: development@buildtheearth.net)',
						Referer: 'https://buildtheearth.net',
						Origin: 'https://buildtheearth.net',
					},
					body: params.toString(),
					signal: AbortSignal.timeout(45000),
				})

				if (!res.ok) {
					throw new Error(`Endpoint ${overpassUrl} returned status ${res.status}`)
				}

				const resData = (await res.json()) as any
				if (resData?.elements && resData.elements.length > 0) {
					buildings = parseInt(resData.elements[0]?.tags?.total) || 0
				}
				this.logger.debug(`Fetched building count for claim ${claimId}: ${buildings} (via ${overpassUrl})`)
				overpassSuccess = true
				break
			} catch (error: any) {
				lastOverpassError = error
				const detailedError = error?.cause?.message || error?.message || String(error)
				this.logger.warn(`Overpass request to ${overpassUrl} failed: ${detailedError}`)
			}
		}

		if (!overpassSuccess && lastOverpassError) {
			this.logger.error(`All Overpass API endpoints failed for claim ${claimId}: ${lastOverpassError.message}`)
			// Rethrow so that the job gets retried by BullMQ
			throw lastOverpassError
		}

		// 3. Fetch geocoded location details from Nominatim
		let osmName = claim.osmName || ''
		let city = claim.city || ''
		let name = claim.name || ''

		try {
			await SyncClaimOsmTask.pace()
			const [lng, lat] = center.split(', ').map(parseFloat)
			const nominatimUrl = `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&accept-language=en&zoom=18`

			const res = await fetch(nominatimUrl, {
				headers: {
					'User-Agent': 'BuildTheEarth/1.0 (contact: development@buildtheearth.net)',
				},
				signal: AbortSignal.timeout(15000),
			})

			if (!res.ok) {
				throw new Error(`Nominatim API responded with status ${res.status}`)
			}

			const resData = (await res.json()) as any
			if (resData?.error) {
				this.logger.warn(`Nominatim geocoding error: ${resData.error}`)
			} else if (resData) {
				osmName = resData.display_name || ''
				name = claim.name
					? claim.name
					: resData.name !== ''
						? resData.name
						: `${resData.address?.road || ''} ${resData.address?.house_number || ''}`.trim() ||
							resData.display_name?.split(',')?.[0] ||
							''

				city = claim.city
					? claim.city
					: resData.address?.city ||
						resData.address?.town ||
						resData.address?.hamlet ||
						resData.address?.township ||
						resData.address?.village ||
						resData.address?.suburb ||
						resData.address?.neighbourhood ||
						resData.address?.county ||
						''
			}
			this.logger.debug(`Fetched geocoding details for claim ${claimId}: name="${name}", city="${city}"`)
		} catch (error: any) {
			this.logger.error(`Failed to reverse geocode claim ${claimId}: ${error.message}`)
			// Rethrow so that the job gets retried by BullMQ
			throw error
		}

		// 4. Update the DB with the results
		await this.prisma.claim.update({
			where: { id: claimId },
			data: {
				center,
				buildings,
				osmName,
				city,
				name,
			},
		})

		this.logger.debug(`Successfully completed details sync for claim: ${claimId}`)
	}
}
