"""Streaming RAG chat endpoint."""

import json
import time

from fastapi import APIRouter, Depends
from motor.motor_asyncio import AsyncIOMotorDatabase
from pydantic import BaseModel
from sse_starlette.sse import EventSourceResponse

from app.ai import get_ai_provider
from app.db.models import Conversation, Message
from app.db.mongo import get_db
from app.ids import conversation_id, message_id

router = APIRouter(tags=["chat"])


class ChatBody(BaseModel):
    project_id: str
    message: str
    conversation_id: str | None = None


@router.post("/chat")
async def chat(body: ChatBody, db: AsyncIOMotorDatabase = Depends(get_db)):
    provider = get_ai_provider()
    print(f'\n[CHAT] CHAT — project: {body.project_id[:16]}… | "{body.message[:60]}"')

    conv_id = body.conversation_id
    if not conv_id:
        existing = await db.conversations.find_one({"project_id": body.project_id})
        if existing:
            conv_id = existing["_id"]
        else:
            conv_id = conversation_id()
            await db.conversations.insert_one(
                Conversation(_id=conv_id, project_id=body.project_id).model_dump(by_alias=True)
            )

    await db.messages.insert_one(
        Message(_id=message_id(), conversation_id=conv_id, role="user", content=body.message).model_dump(
            by_alias=True
        )
    )

    context: list[str] = []
    master = await db.files.find_one(
        {"project_id": body.project_id, "kind": "master"},
        sort=[("version", -1)],
    )
    if master:
        context.append(f"[Master Document]\n{master['content']}")

    start = time.time()

    async def event_stream():
        full = ""
        async for chunk in provider.chat_stream(
            [{"role": "user", "content": body.message}],
            context,
        ):
            full += chunk
            yield {"data": json.dumps({"text": chunk})}
        yield {"data": "[DONE]"}

        await db.messages.insert_one(
            Message(_id=message_id(), conversation_id=conv_id, role="assistant", content=full).model_dump(
                by_alias=True
            )
        )
        ms = int((time.time() - start) * 1000)
        print(f"   [OK] Response: {len(full)} chars in {ms}ms")

    return EventSourceResponse(event_stream())
