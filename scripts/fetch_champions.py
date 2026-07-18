from pathlib import Path
import json
import os
import sys
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data"
DATA_PATH = DATA_DIR / "champions.json"
ENV_PATH = ROOT / ".env"

def load_dotenv(path: Path):
    values = {}
    if not path.exists():
        return values

    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        values[key.strip()] = value.strip().strip('"').strip("'")
    return values

def get_setting(key: str, default=None):
    env_values = load_dotenv(ENV_PATH)
    return os.getenv(key) or env_values.get(key) or default

def fetch_json(url: str, headers=None):
    print(f"Requesting: {url}")
    req = Request(url, headers=headers or {"User-Agent": "Mozilla/5.0", "Accept": "application/json"})
    with urlopen(req, timeout=30) as response:
        body = response.read().decode("utf-8")
        return json.loads(body)

def normalize_champions(payload):
    # Supports a few common shapes.
    if isinstance(payload, list):
        return payload

    if isinstance(payload, dict):
        if isinstance(payload.get("champions"), list):
            return payload["champions"]

        if isinstance(payload.get("data"), list):
            return payload["data"]

        if isinstance(payload.get("data"), dict):
            data = payload["data"]
            return [
                {
                    "id": champion.get("id") or champion.get("name"),
                    "key": champion.get("key"),
                    "name": champion.get("name") or champion.get("id"),
                    "title": champion.get("title", ""),
                    "icon": champion.get("icon", ""),
                }
                for champion in data.values()
            ]

    return []

def main():
    api_key = get_setting("RIOT_API_KEY")
    print(api_key)
    api_url = get_setting("RIOT_API_URL", "https://europe.api.riotgames.com/lol/platform/v3/champions")

    if not api_key:
        raise RuntimeError("RIOT_API_KEY is missing. Put it in .env at the project root.")

    headers = {
        "X-Riot-Token": api_key,
        "User-Agent": "Mozilla/5.0",
        "Accept": "application/json",
    }

    try:
        raw_payload = fetch_json(api_url, headers=headers)
        champions = normalize_champions(raw_payload)

        if not champions:
            raise RuntimeError(f"No champion data found in response from {api_url}")

        payload = {
            "source": "riot-api",
            "endpoint": api_url,
            "champions": champions,
        }

        DATA_DIR.mkdir(parents=True, exist_ok=True)
        DATA_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

        print(f"Saved {len(champions)} champions to {DATA_PATH.relative_to(ROOT)}")
    except HTTPError as exc:
        print(f"HTTP error {exc.code} for {exc.geturl()}")
        print(exc.read().decode("utf-8", errors="ignore"))
        sys.exit(1)
    except URLError as exc:
        print(f"Network error: {exc.reason}")
        sys.exit(1)
    except Exception as exc:
        print(f"Unexpected error: {exc}")
        import traceback
        traceback.print_exc()
        sys.exit(1)

if __name__ == "__main__":
    main()