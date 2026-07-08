"""WebSocket connection manager for live readers and chat."""
from typing import Dict, Set
from fastapi import WebSocket
import json


class ReaderRoomManager:
    def __init__(self):
        # ebook_id -> set of (websocket, user_id, user_name)
        self.rooms: Dict[str, Set[WebSocket]] = {}
        self.meta: Dict[WebSocket, dict] = {}

    async def connect(self, ebook_id: str, ws: WebSocket, user_id: str, user_name: str):
        await ws.accept()
        self.rooms.setdefault(ebook_id, set()).add(ws)
        self.meta[ws] = {"ebook_id": ebook_id, "user_id": user_id, "user_name": user_name}
        await self.broadcast_count(ebook_id)

    def disconnect(self, ws: WebSocket):
        info = self.meta.pop(ws, None)
        if info:
            room = self.rooms.get(info["ebook_id"])
            if room:
                room.discard(ws)
                if not room:
                    self.rooms.pop(info["ebook_id"], None)
            return info["ebook_id"]
        return None

    def count(self, ebook_id: str) -> int:
        return len(self.rooms.get(ebook_id, set()))

    async def broadcast(self, ebook_id: str, payload: dict):
        dead = []
        for ws in list(self.rooms.get(ebook_id, set())):
            try:
                await ws.send_text(json.dumps(payload))
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(ws)

    async def broadcast_count(self, ebook_id: str):
        await self.broadcast(ebook_id, {"type": "count", "count": self.count(ebook_id)})


manager = ReaderRoomManager()
