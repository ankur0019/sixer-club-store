"""Emergent object storage client."""
import os
import requests
import logging
import time

logger = logging.getLogger(__name__)

STORAGE_URL = "https://integrations.emergentagent.com/objstore/api/v1/storage"
EMERGENT_KEY = os.environ.get("EMERGENT_LLM_KEY")
APP_NAME = os.environ.get("APP_NAME", "libroearn")

_storage_key = None


def init_storage(force: bool = False):
    global _storage_key
    if _storage_key and not force:
        return _storage_key
    resp = requests.post(f"{STORAGE_URL}/init", json={"emergent_key": EMERGENT_KEY}, timeout=30)
    resp.raise_for_status()
    _storage_key = resp.json()["storage_key"]
    logger.info("Emergent storage initialized")
    return _storage_key


def put_object(path: str, data: bytes, content_type: str) -> dict:
    for attempt in range(3):
        try:
            key = init_storage(force=(attempt > 0))
            resp = requests.put(
                f"{STORAGE_URL}/objects/{path}",
                headers={"X-Storage-Key": key, "Content-Type": content_type},
                data=data,
                timeout=180,
            )
            if resp.status_code == 403 and attempt < 2:
                logger.warning("Storage 403, reinitializing key")
                continue
            resp.raise_for_status()
            return resp.json()
        except requests.HTTPError as e:
            if attempt == 2:
                logger.exception(f"put_object failed at path={path}: {e.response.text if e.response else e}")
                raise
            time.sleep(1 + attempt)
        except Exception as e:
            if attempt == 2:
                logger.exception(f"put_object exception: {e}")
                raise
            time.sleep(1 + attempt)


def get_object(path: str):
    for attempt in range(2):
        key = init_storage(force=(attempt > 0))
        resp = requests.get(
            f"{STORAGE_URL}/objects/{path}",
            headers={"X-Storage-Key": key},
            timeout=120,
        )
        if resp.status_code == 403 and attempt == 0:
            continue
        resp.raise_for_status()
        return resp.content, resp.headers.get("Content-Type", "application/octet-stream")
