"""Prefixed nanoid generators."""

from nanoid import generate  # type: ignore[import-untyped]

_ALPHA = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_-"


def _id(prefix: str) -> str:
    return f"{prefix}{generate(_ALPHA, 16)}"


def project_id() -> str:
    return _id("proj_")


def meeting_id() -> str:
    return _id("mtg_")


def segment_id() -> str:
    return _id("seg_")


def file_id() -> str:
    return _id("file_")


def conversation_id() -> str:
    return _id("conv_")


def message_id() -> str:
    return _id("msg_")


def speaker_id() -> str:
    return _id("spk_")


def decision_id() -> str:
    return _id("dec_")


def action_item_id() -> str:
    return _id("act_")


def highlight_id() -> str:
    return _id("hlt_")


def topic_id() -> str:
    return _id("top_")


def blocker_id() -> str:
    return _id("blk_")


def source_id() -> str:
    return _id("src_")


def change_id() -> str:
    return _id("chg_")


def ai_call_id() -> str:
    return _id("aic_")
