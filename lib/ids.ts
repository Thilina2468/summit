import { nanoid } from 'nanoid';

export function projectId(): string {
  return `proj_${nanoid(16)}`;
}

export function meetingId(): string {
  return `mtg_${nanoid(16)}`;
}

export function segmentId(): string {
  return `seg_${nanoid(16)}`;
}

export function fileId(): string {
  return `file_${nanoid(16)}`;
}

export function conversationId(): string {
  return `conv_${nanoid(16)}`;
}

export function messageId(): string {
  return `msg_${nanoid(16)}`;
}

export function speakerId(): string {
  return `spk_${nanoid(16)}`;
}

export function decisionId(): string {
  return `dec_${nanoid(16)}`;
}

export function actionItemId(): string {
  return `act_${nanoid(16)}`;
}

export function highlightId(): string {
  return `hlt_${nanoid(16)}`;
}

export function topicId(): string {
  return `top_${nanoid(16)}`;
}

export function blockerId(): string {
  return `blk_${nanoid(16)}`;
}

export function changeId(): string {
  return `chg_${nanoid(16)}`;
}

export function aiCallId(): string {
  return `aic_${nanoid(16)}`;
}
