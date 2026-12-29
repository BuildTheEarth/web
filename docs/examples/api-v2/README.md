# API v2 example clients

The API v2 works with access tokens that expire after 24 hours. These clients request one with the ID and API token of your build team, reuse it, and get a new one before it expires, so your code never has to deal with it.

| Language   | File                         | Needs                                        |
| ---------- | ---------------------------- | -------------------------------------------- |
| TypeScript | [`bte-api.ts`](./bte-api.ts) | Node.js 18 or newer                          |
| Python     | [`bte_api.py`](./bte_api.py) | Python 3.9 or newer (no support for uploads) |

Copy the file into your project, neither of them has dependencies. Use them on a server only, never in a website or a mod: anyone who has your API token can act as your team.

## TypeScript

```ts
import { BteApi } from './bte-api'

const api = new BteApi({
	buildTeamId: process.env.BTE_TEAM_ID!,
	token: process.env.BTE_API_TOKEN!,
})

const { data } = await api.request('GET', '/areas', { query: { limit: 50 } })
await api.request('PUT', `/areas/${data[0].id}`, { body: { finished: true } })
```

## Python

```python
import os
from bte_api import BteApi

api = BteApi(build_team_id=os.environ["BTE_TEAM_ID"], token=os.environ["BTE_API_TOKEN"])

areas = api.request("GET", "/areas", query={"limit": 50})["data"]
api.request("PUT", f"/areas/{areas[0]['id']}", body={"finished": True})
```

## Writing your own

1. `POST /v2/auth/token` with `buildTeamId` and `token`. The response has the `access_token` and `expires_in`, the number of seconds it is valid.
2. Send it with every request as `Authorization: Bearer <access_token>`, and keep using the same one.
3. Request a new one shortly before it expires, or when a request answers `401`. Repeat that request once.
