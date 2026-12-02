const normalize = (sql: string) => sql.replace(/--[^\n]*/g, '').replace(/\s+/g, ' ').trim()

Deno.test('thumbnail bootstrap matches the incremental migration', async () => {
  const schema = await Deno.readTextFile(new URL('../../supabase-schema.sql', import.meta.url))
  const marker = '-- Private attachment thumbnails (202612010001).'
  const migration = await Deno.readTextFile(new URL('../migrations/202612010001_task_attachment_thumbnails.sql', import.meta.url))
  if (!schema.includes(marker) || normalize(schema.split(marker)[1]) !== normalize(migration)) {
    throw new Error('Thumbnail bootstrap and migration differ')
  }
})
