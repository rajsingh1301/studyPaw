import type { TaskSource } from '@shared/taskSource'
import type { Task, TaskUpdate } from '@shared/types'
import { dataPath, readJson, writeJson } from '../storage/jsonFile'
import type { NotionApi } from './api'
import {
  blocksText,
  doneUpdate,
  isRow,
  listSchema,
  pageTitle,
  propsToFetch,
  rowToTask,
  todoToTask,
  type NotionBlock,
  type NotionDataSource,
  type NotionPage,
  type NotionTaskRecord
} from './extract'

// Tasks from Notion, cached on disk (<userData>/data/notion-tasks.json) so they
// show instantly and work offline. Read-only here except for done/not done,
// which is written back to Notion.

/** Limits that keep one sync well inside Notion's ~3 requests/second. */
const MAX_ROWS_PER_LIST = 300
const MAX_PAGES_FOR_TODOS = 25
const MAX_NOTES_FETCHES = 30
/** Done rows edited this recently still show (so today's ticks don't vanish). */
const KEEP_DONE_MS = 3 * 24 * 3600_000

interface Cache {
  records: NotionTaskRecord[]
  lists: string[]
  syncedAt?: number
}

export interface SyncSummary {
  openTasks: number
  lists: string[]
}

export class NotionTaskSource implements TaskSource {
  readonly kind = 'notion' as const
  private cache: Cache

  constructor(
    private readonly api: () => NotionApi,
    private readonly file = dataPath('notion-tasks.json')
  ) {
    const raw = readJson(this.file) as Partial<Cache> | undefined
    this.cache = { records: Array.isArray(raw?.records) ? raw.records : [], lists: raw?.lists ?? [], ...(raw?.syncedAt ? { syncedAt: raw.syncedAt } : {}) }
  }

  get syncedAt(): number | undefined {
    return this.cache.syncedAt
  }

  summary(): SyncSummary {
    return { openTasks: this.cache.records.filter((r) => r.task.status !== 'done').length, lists: this.cache.lists }
  }

  clear(): void {
    this.cache = { records: [], lists: [] }
    writeJson(this.file, this.cache)
  }

  async listTasks(): Promise<Task[]> {
    return this.cache.records.map((r) => ({ ...r.task }))
  }

  async getTask(id: string): Promise<Task | undefined> {
    const r = this.cache.records.find((x) => x.task.id === id)
    return r && { ...r.task }
  }

  async markDone(id: string): Promise<Task> {
    return this.setDone(id, true)
  }

  /** Only done / not done can change here; everything else is edited in Notion. */
  async updateTask(id: string, update: TaskUpdate): Promise<Task> {
    const keys = Object.keys(update).filter((k) => update[k as keyof TaskUpdate] !== undefined)
    if (keys.length === 1 && keys[0] === 'status') return this.setDone(id, update.status === 'done')
    throw new Error('This task lives in Notion: edit it there, then press Sync.')
  }

  private async setDone(id: string, done: boolean): Promise<Task> {
    const record = this.cache.records.find((r) => r.task.id === id)
    if (!record) throw new Error('That Notion task is gone. Press Sync to refresh.')
    const { path, body } = doneUpdate(record.target, done)
    await this.api().request('PATCH', path, body)
    record.task = { ...record.task, status: done ? 'done' : 'todo' }
    this.save()
    return { ...record.task }
  }

  private save(): void {
    writeJson(this.file, this.cache)
  }

  /** Fetch every task list and to-do the user shared with StudyPaw. */
  async sync(): Promise<SyncSummary> {
    const api = this.api()
    const records: NotionTaskRecord[] = []
    const lists = new Set<string>()
    const now = Date.now()

    // 1. Task databases.
    const sources = await api.all<NotionDataSource>('POST', '/v1/search', { filter: { property: 'object', value: 'data_source' } })
    for (const ds of sources) {
      const schema = listSchema(ds)
      if (!schema) continue
      const rows = await api.all<NotionPage>(
        'POST',
        `/v1/data_sources/${ds.id}/query`,
        {},
        propsToFetch(schema).map((p) => ['filter_properties', p] as [string, string]),
        MAX_ROWS_PER_LIST
      )
      let found = 0
      for (const row of rows) {
        const rec = rowToTask(row, schema)
        if (!rec) continue
        const edited = row.last_edited_time ? Date.parse(row.last_edited_time) : now
        if (rec.task.status === 'done' && now - edited > KEEP_DONE_MS) continue
        records.push(rec)
        found++
      }
      if (found) lists.add(schema.name)
    }

    // 2. To-do checkboxes on ordinary pages (newest first).
    const pages = await api.all<NotionPage>(
      'POST',
      '/v1/search',
      { filter: { property: 'object', value: 'page' }, sort: { timestamp: 'last_edited_time', direction: 'descending' } },
      [],
      200
    )
    for (const page of pages.filter((p) => !isRow(p) && !p.in_trash).slice(0, MAX_PAGES_FOR_TODOS)) {
      const title = pageTitle(page)
      const todos = await this.collectTodos(page.id, 2)
      let found = 0
      for (const block of todos) {
        const rec = todoToTask(block, { title, ...(page.url ? { url: page.url } : {}) })
        if (rec && rec.task.status !== 'done') {
          records.push(rec)
          found++
        }
      }
      if (found) lists.add(title)
    }

    // 3. Notes for open database tasks (the page body), to plan and quiz from.
    const previous = new Map(this.cache.records.map((r) => [r.task.id, r.task.notes]))
    let fetched = 0
    for (const rec of records) {
      if (rec.target.kind === 'todo' || rec.task.status === 'done') continue
      const known = previous.get(rec.task.id)
      if (known !== undefined && fetched >= MAX_NOTES_FETCHES) {
        rec.task.notes = known
        continue
      }
      if (fetched >= MAX_NOTES_FETCHES) continue
      fetched++
      const blocks = await api.all<NotionBlock>('GET', `/v1/blocks/${rec.target.pageId}/children`, {}, [], 100).catch(() => [])
      rec.task.notes = blocksText(blocks)
    }

    this.cache = { records, lists: [...lists], syncedAt: Date.now() }
    this.save()
    return this.summary()
  }

  /** to_do blocks on a page, looking `depth` levels into toggles, columns and lists. */
  private async collectTodos(blockId: string, depth: number): Promise<NotionBlock[]> {
    const children = await this.api().all<NotionBlock>('GET', `/v1/blocks/${blockId}/children`, {}, [], 200).catch(() => [])
    const out: NotionBlock[] = []
    for (const b of children) {
      if (b.type === 'to_do') out.push(b)
      // Child pages and databases are found by search on their own.
      if (depth > 1 && b.has_children && b.type !== 'child_page' && b.type !== 'child_database') {
        out.push(...(await this.collectTodos(b.id, depth - 1)))
      }
    }
    return out
  }
}
