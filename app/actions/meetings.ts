'use server';

import { revalidatePath } from 'next/cache';
import {
  createMeeting as dbCreate,
  deleteMeeting as dbDelete,
} from '@/db/queries/meetings';

export async function createMeeting(formData: FormData) {
  const projectId = formData.get('projectId') as string;
  const title = (formData.get('title') as string) || undefined;
  const type = (formData.get('type') as 'in_person' | 'online') || 'in_person';

  if (!projectId) {
    return { error: 'Project ID is required' };
  }

  const id = await dbCreate({ projectId, title, type });
  revalidatePath('/meetings');
  revalidatePath(`/projects/${projectId}`);
  return { id };
}

export async function deleteMeeting(id: string) {
  await dbDelete(id);
  revalidatePath('/meetings');
}
