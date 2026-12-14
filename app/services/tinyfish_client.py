import httpx
import time
import copy
from app.config import settings

SEARCH_URL = "https://api.search.tinyfish.ai/"
FETCH_URL = "https://api.fetch.tinyfish.ai/"
AGENT_SSE_URL = "https://agent.tinyfish.ai/v1/automation/run-sse"
_SEARCH_CACHE: dict[str, tuple[float, dict]] = {}
_FETCH_CACHE: dict[tuple[str, ...], tuple[float, dict | list]] = {}


def _cache_get(cache, key):
    item = cache.get(key)
    if not item:
        return None
    expires_at, value = item
    if expires_at < time.monotonic():
        cache.pop(key, None)
        return None
    return copy.deepcopy(value)


def _cache_set(cache, key, value):
    cache[key] = (time.monotonic() + max(0, settings.search_cache_seconds), copy.deepcopy(value))


class TinyFishError(RuntimeError):
    pass


class TinyFishClient:
    """Small async wrapper around TinyFish public Search and Fetch APIs."""

    def __init__(self, api_key: str | None = None):
        self.api_key = api_key if api_key is not None else settings.tinyfish_api_key
        self.timeout = httpx.Timeout(settings.http_timeout_seconds, connect=15.0)

    def _headers(self) -> dict[str, str]:
        if not self.api_key:
            raise TinyFishError("TinyFish API key is not configured. Add TINYFISH_API_KEY to backend/.env.")
        return {"X-API-Key": self.api_key, "Accept": "application/json"}

    async def search(self, query: str) -> dict:
        if not settings.tinyfish_search_enabled:
            raise TinyFishError("TinyFish Search is disabled in configuration.")
        cached = _cache_get(_SEARCH_CACHE, query)
        if cached is not None:
            return cached
        async with httpx.AsyncClient(timeout=self.timeout) as client:
            response = await client.get(
                SEARCH_URL,
                params={"query": query, "location": "IN", "language": "en"},
                headers=self._headers(),
            )
        if response.status_code >= 400:
            raise TinyFishError(f"TinyFish Search returned HTTP {response.status_code}: {response.text[:300]}")
        try:
            result = response.json()
            _cache_set(_SEARCH_CACHE, query, result)
            return result
        except ValueError as exc:
            raise TinyFishError("TinyFish Search returned a non-JSON response.") from exc

    async def fetch(self, urls: list[str]) -> dict | list:
        if not settings.tinyfish_fetch_enabled:
            raise TinyFishError("TinyFish Fetch is disabled in configuration.")
        if not urls:
            return {"results": []}
        if len(urls) > 10:
            raise ValueError("TinyFish Fetch accepts at most 10 URLs per request.")
        cache_key = tuple(urls)
        cached = _cache_get(_FETCH_CACHE, cache_key)
        if cached is not None:
            return cached
        async with httpx.AsyncClient(timeout=self.timeout) as client:
            response = await client.post(
                FETCH_URL,
                json={"urls": urls, "format": "markdown", "links": True},
                headers={**self._headers(), "Content-Type": "application/json"},
            )
        if response.status_code >= 400:
            raise TinyFishError(f"TinyFish Fetch returned HTTP {response.status_code}: {response.text[:300]}")
        try:
            result = response.json()
            _cache_set(_FETCH_CACHE, cache_key, result)
            return result
        except ValueError as exc:
            raise TinyFishError("TinyFish Fetch returned a non-JSON response.") from exc

    async def agent_extract(self, url: str, goal: str) -> str:
        """Optional metered escalation. Disabled by default; never used in MVP discovery."""
        if not settings.tinyfish_agent_enabled:
            raise TinyFishError("TinyFish Agent escalation is disabled. Enable it explicitly in .env.")
        async with httpx.AsyncClient(timeout=httpx.Timeout(180.0, connect=15.0)) as client:
            async with client.stream(
                "POST", AGENT_SSE_URL,
                json={"url": url, "goal": goal},
                headers={**self._headers(), "Content-Type": "application/json", "Accept": "text/event-stream"},
            ) as response:
                if response.status_code >= 400:
                    body = (await response.aread()).decode("utf-8", errors="replace")
                    raise TinyFishError(f"TinyFish Agent returned HTTP {response.status_code}: {body[:300]}")
                chunks = []
                async for line in response.aiter_lines():
                    if line.startswith("data:"):
                        chunks.append(line[5:].strip())
                return "\n".join(chunks)
