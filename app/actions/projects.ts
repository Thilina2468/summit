"use server";

import { revalidatePath } from "next/cache";
import {
  createProject as dbCreate,
  updateProject as dbUpdate,
  deleteProject as dbDelete,
} from "@/db/queries/projects";

export async function createProject(formData: FormData) {
  const name = formData.get("name") as string;
  const category = (formData.get("category") as string) || "other";
  const description = (formData.get("description") as string) || undefined;

  if (!name?.trim()) {
    return { error: "Project name is required" };
  }

  const id = await dbCreate({ name: name.trim(), category, description });
  revalidatePath("/");
  revalidatePath("/dashboard");
  return { id };
}

export async function updateProject(id: string, formData: FormData) {
  const name = formData.get("name") as string | undefined;
  const category = formData.get("category") as string | undefined;
  const description = formData.get("description") as string | undefined;

  await dbUpdate(id, {
    ...(name ? { name } : {}),
    ...(category ? { category } : {}),
    ...(description !== undefined ? { description } : {}),
  });

  revalidatePath("/");
  revalidatePath("/dashboard");
}

export async function deleteProject(id: string) {
  await dbDelete(id);
  revalidatePath("/");
  revalidatePath("/dashboard");
}
