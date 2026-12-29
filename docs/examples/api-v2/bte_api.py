"""Client for the BuildTheEarth API v2 that takes care of the access token.

Copy this file into your project. It has no dependencies and needs Python 3.9 or
newer. Keep it on a server: it holds the API token of your team.

    api = BteApi(build_team_id="...", token="...")
    areas = api.request("GET", "/areas", query={"limit": 50})
"""

import json
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

# Renews the access token this long before it expires, so it cannot run out during a request.
RENEW_BEFORE_SECONDS = 60


class BteApiError(Exception):
    """Raised when the API answers with an error."""

    def __init__(self, status, message):
        super().__init__(f"{status}: {message}")
        self.status = status


class BteApi:
    def __init__(self, build_team_id, token, base_url="https://api.buildtheearth.net/v2"):
        """
        build_team_id: The ID of your build team.
        token: The API token of your build team, from the dashboard. Not the access token.
        """
        self._build_team_id = build_team_id
        self._token = token
        self._base_url = base_url
        self._access_token = None
        self._expires_at = 0.0
        self._lock = threading.Lock()

    def request(self, method, path, query=None, body=None):
        """Sends a request and returns the parsed response, {status, message, data} for most routes.

        Raises BteApiError if the API answers with an error.
        """
        access_token = self._get_access_token()

        try:
            return self._send(method, path, query, body, access_token)
        except BteApiError as error:
            if error.status != 401:
                raise

        # The access token was refused before it expired, so get a new one and try once more.
        return self._send(method, path, query, body, self._get_access_token(refused=access_token))

    def _get_access_token(self, refused=None):
        # Threads that need a new token at the same time wait for the first one to get it.
        with self._lock:
            expired = time.time() >= self._expires_at - RENEW_BEFORE_SECONDS

            if expired or self._access_token == refused:
                credentials = {"buildTeamId": self._build_team_id, "token": self._token}
                data = self._send("POST", "/auth/token", body=credentials)["data"]
                self._access_token = data["access_token"]
                self._expires_at = time.time() + data["expires_in"]

            return self._access_token

    def _send(self, method, path, query=None, body=None, access_token=None):
        url = self._base_url + path
        if query:
            values = {k: str(v).lower() if isinstance(v, bool) else v for k, v in query.items()}
            url += "?" + urllib.parse.urlencode(values)

        request = urllib.request.Request(url, method=method, headers={"User-Agent": "bte-api-client"})
        if body is not None:
            request.data = json.dumps(body).encode()
            request.add_header("Content-Type", "application/json")
        if access_token:
            request.add_header("Authorization", f"Bearer {access_token}")

        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                return json.load(response)
        except urllib.error.HTTPError as error:
            try:
                message = json.load(error)["message"]
            except (ValueError, KeyError, TypeError):
                message = error.reason
            raise BteApiError(error.code, message) from None
