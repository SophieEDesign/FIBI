type StorageObject = { name: string; id?: string | null; metadata?: unknown }

type StorageBucket = {
  list: (
    path: string,
    options: { limit: number; offset: number; sortBy: { column: string; order: string } }
  ) => Promise<{ data: StorageObject[] | null; error: unknown }>
  remove: (paths: string[]) => Promise<{ error: unknown }>
}

const PAGE = 100

async function collectFiles(bucket: StorageBucket, folder: string, out: string[]): Promise<void> {
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await bucket.list(folder, {
      limit: PAGE,
      offset,
      sortBy: { column: 'name', order: 'asc' },
    })
    if (error) throw error
    for (const entry of data ?? []) {
      const path = `${folder}/${entry.name}`
      // Folders come back without an id.
      if (entry.id) out.push(path)
      else await collectFiles(bucket, path, out)
    }
    if (!data || data.length < PAGE) return
  }
}

/** Remove everything stored under one user's folder. */
export async function removeUserFiles(bucket: StorageBucket, userId: string): Promise<number> {
  if (!userId || userId.includes('/')) throw new Error('Invalid user folder')
  const files: string[] = []
  await collectFiles(bucket, userId, files)
  for (let i = 0; i < files.length; i += PAGE) {
    const { error } = await bucket.remove(files.slice(i, i + PAGE))
    if (error) throw error
  }
  return files.length
}
