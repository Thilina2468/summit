'use server';

import { revalidatePath } from 'next/cache';
import {
  createFile as dbCreate,
  updateFile as dbUpdate,
  deleteFile as dbDelete,
} from '@/db/queries/files';

export async function createFile(formData: FormData) {
  const projectId = formData.get('projectId') as string;
  const kind = (formData.get('kind') as string) || 'custom';
  const title = formData.get('title') as string;
  const content = formData.get('content') as string;

  if (!projectId || !title || !content) {
    return { error: 'Missing required fields' };
  }

  const id = await dbCreate({
    projectId,
    kind: kind as 'master' | 'summary' | 'decisions' | 'actions' | 'risks' | 'custom',
    title,
    content,
  });
  revalidatePath(`/projects/${projectId}`);
  return { id };
}

export async function updateFile(id: string, formData: FormData) {
  const title = formData.get('title') as string | undefined;
  const content = formData.get('content') as string | undefined;

  await dbUpdate(id, {
    ...(title ? { title } : {}),
    ...(content ? { content } : {}),
  });
}

export async function deleteFile(id: string) {
  await dbDelete(id);
}
