"""Streaming RAG chat endpoint."""

import json
import time

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession
from sse_starlette.sse import EventSourceResponse

from app.ai import get_ai_provider
from app.db.engine import get_session
from app.db.models import Conversation, FileDoc, Message
from app.ids import conversation_id, message_id

router = APIRouter(tags=["chat"])


class ChatBody(BaseModel):
    project_id: str
    message: str
    conversation_id: str | None = None


@router.post("/chat")
async def chat(body: ChatBody, session: AsyncSession = Depends(get_session)):
    provider = get_ai_provider()
    print(f'\n[CHAT] CHAT — project: {body.project_id[:16]}… | "{body.message[:60]}"')

    # Get or create conversation
    conv_id = body.conversation_id
    if not conv_id:
        existing = (
            await session.exec(select(Conversation).where(Conversation.project_id == body.project_id).limit(1))
        ).first()
        if existing:
            conv_id = existing.id
        else:
            conv_id = conversation_id()
            session.add(Conversation(id=conv_id, project_id=body.project_id))
            await session.commit()

    # Save user message
    session.add(Message(id=message_id(), conversation_id=conv_id, role="user", content=body.message))
    await session.commit()

    # Get master doc as context
    context: list[str] = []
    master = (
        await session.exec(
            select(FileDoc)
            .where(FileDoc.project_id == body.project_id, FileDoc.kind == "master")
            .order_by(FileDoc.version.desc())  # type: ignore[union-attr]
            .limit(1)
        )
    ).first()
    if master:
        context.append(f"[Master Document]\n{master.content}")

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

        # Save assistant message
        session.add(Message(id=message_id(), conversation_id=conv_id, role="assistant", content=full))  # type: ignore[arg-type]
        await session.commit()
        ms = int((time.time() - start) * 1000)
        print(f"   [OK] Response: {len(full)} chars in {ms}ms")

    return EventSourceResponse(event_stream())
