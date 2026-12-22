import type { Task, TaskStatus } from '@shared/types'

// Pure mapping from Notion objects to StudyPaw tasks (no Electron, no network).
//
// Where tasks come from:
//   - databases (data sources) that look like task lists: they have a checkbox
//     or a status property. Each row is a task.
//   - to-do checkboxes on ordinary pages ("This week" with [ ] items).

type RichText = { plain_text?: string }[]
type Prop = { id: string; name?: string; type: string; [key: string]: unknown }

export interface NotionDataSource {
  object: 'data_source'
  id: string
  title?: RichText
  url?: string
  properties: Record<string, Prop>
}

export interface NotionPage {
  object: 'page'
  id: string
  url?: string
  last_edited_time?: string
  in_trash?: boolean
  archived?: boolean
  parent?: { type: string; [key: string]: unknown }
  properties: Record<string, Prop>
}

export interface NotionBlock {
  object: 'block'
  id: string
  type: string
  has_children?: boolean
  in_trash?: boolean
  [key: string]: unknown
}

/** How to read (and write back) "done" for one task list. */
export interface ListSchema {
  dataSourceId: string
  name: string
  titleProp: string
  /** A checkbox meaning "done". */
  checkbox?: { id: string; name: string }
  /** A status property: which options mean done or in progress, and which to set when done. */
  status?: { id: string; name: string; doneIds: string[]; inProgressIds: string[]; doneName?: string }
  due?: { id: string; name: string }
}

/** How to mark a Notion task done (or not) later. */
export type DoneTarget =
  | { kind: 'checkbox'; pageId: string; prop: string }
  | { kind: 'status'; pageId: string; prop: string; doneName: string; undoneName?: string }
  | { kind: 'todo'; blockId: string }

export interface NotionTaskRecord {
  task: Task
  target: DoneTarget
}

export const plain = (rt: unknown): string =>
  Array.isArray(rt) ? (rt as RichText).map((t) => t.plain_text ?? '').join('').trim() : ''

export const taskId = (notionId: string) => `notion:${notionId}`

const DONE_NAMES = /\b(done|complete[d]?|finished|closed|read|watched|submitted)\b/i
const IN_PROGRESS_NAMES = /\b(in progress|doing|started|ongoing|active)\b/i
const DUE_NAMES = /\b(due|deadline|date|when|by)\b/i

/** Whether a database looks like a task list, and how to read it. Null if it doesn't. */
export function listSchema(ds: NotionDataSource): ListSchema | null {
  const props: (Prop & { name: string })[] = Object.entries(ds.properties).map(([name, p]) => ({ ...p, name }))
  const title = props.find((p) => p.type === 'title')
  if (!title) return null

  const checkboxes = props.filter((p) => p.type === 'checkbox')
  const checkbox = checkboxes.find((p) => DONE_NAMES.test(p.name) || /check|tick/i.test(p.name)) ?? checkboxes[0]

  let status: ListSchema['status']
  const statusProp = props.find((p) => p.type === 'status')
  if (statusProp) {
    const config = statusProp.status as
      | { options?: { id: string; name: string }[]; groups?: { name: string; option_ids: string[] }[] }
      | undefined
    const options = config?.options ?? []
    const groups = config?.groups ?? []
    const doneGroups = groups.filter((g) => DONE_NAMES.test(g.name))
    const progressGroups = groups.filter((g) => IN_PROGRESS_NAMES.test(g.name))
    const doneIds = doneGroups.length ? doneGroups.flatMap((g) => g.option_ids) : options.filter((o) => DONE_NAMES.test(o.name)).map((o) => o.id)
    const inProgressIds = progressGroups.length
      ? progressGroups.flatMap((g) => g.option_ids)
      : options.filter((o) => IN_PROGRESS_NAMES.test(o.name)).map((o) => o.id)
    const doneOption = options.find((o) => o.id === doneIds[0])
    status = { id: statusProp.id, name: statusProp.name, doneIds, inProgressIds, ...(doneOption ? { doneName: doneOption.name } : {}) }
  }

  // Without a way to tell done from not done, it's a notes database, not a task list.
  if (!checkbox && !(status && status.doneIds.length)) return null

  const dates = props.filter((p) => p.type === 'date')
  const due = dates.find((p) => DUE_NAMES.test(p.name)) ?? dates[0]
  return {
    dataSourceId: ds.id,
    name: plain(ds.title) || 'Untitled database',
    titleProp: title.name,
    ...(checkbox ? { checkbox: { id: checkbox.id, name: checkbox.name } } : {}),
    ...(status && status.doneIds.length ? { status } : {}),
    ...(due ? { due: { id: due.id, name: due.name } } : {})
  }
}

/** The property ids to ask for when querying (2026-12-01 returns only the title otherwise). */
export function propsToFetch(schema: ListSchema): string[] {
  return ['title', schema.checkbox?.id, schema.status?.id, schema.due?.id].filter((x): x is string => Boolean(x))
}

function prop(page: NotionPage, name: string, id?: string): Prop | undefined {
  return page.properties[name] ?? Object.values(page.properties).find((p) => p.id === id)
}

/** A database row as a task, with how to mark it done. */
export function rowToTask(page: NotionPage, schema: ListSchema): NotionTaskRecord | null {
  if (page.in_trash || page.archived) return null
  const titleProp = prop(page, schema.titleProp, 'title') ?? Object.values(page.properties).find((p) => p.type === 'title')
  const title = plain(titleProp?.title)
  if (!title) return null

  let status: TaskStatus = 'todo'
  let target: DoneTarget
  if (schema.status) {
    const value = prop(page, schema.status.name, schema.status.id)?.status as { id?: string; name?: string } | null | undefined
    if (value?.id && schema.status.doneIds.includes(value.id)) status = 'done'
    else if (value?.id && schema.status.inProgressIds.includes(value.id)) status = 'inProgress'
    target = { kind: 'status', pageId: page.id, prop: schema.status.name, doneName: schema.status.doneName ?? 'Done' }
  } else {
    if (prop(page, schema.checkbox!.name, schema.checkbox!.id)?.checkbox === true) status = 'done'
    target = { kind: 'checkbox', pageId: page.id, prop: schema.checkbox!.name }
  }
  // A checkbox wins over status if both exist and it's ticked.
  if (schema.checkbox && schema.status && prop(page, schema.checkbox.name, schema.checkbox.id)?.checkbox === true) status = 'done'

  const date = schema.due ? (prop(page, schema.due.name, schema.due.id)?.date as { start?: string } | null | undefined) : undefined
  const dueDate = date?.start?.slice(0, 10)
  return {
    task: {
      id: taskId(page.id),
      title,
      notes: '',
      status,
      ...(dueDate ? { dueDate } : {}),
      source: 'notion',
      ...(page.url ? { url: page.url } : {}),
      listName: schema.name
    },
    target
  }
}

/** Whether a page is a database row (its to-dos are handled as the row, not as separate tasks). */
export const isRow = (page: NotionPage) => page.parent?.type === 'data_source_id' || page.parent?.type === 'database_id'

/** The title of any page (rows and ordinary pages). */
export const pageTitle = (page: NotionPage) => plain(Object.values(page.properties).find((p) => p.type === 'title')?.title) || 'Untitled'

/** A to-do checkbox on a page as a task. */
export function todoToTask(block: NotionBlock, page: { title: string; url?: string }): NotionTaskRecord | null {
  if (block.type !== 'to_do' || block.in_trash) return null
  const todo = block.to_do as { rich_text?: RichText; checked?: boolean } | undefined
  const title = plain(todo?.rich_text)
  if (!title) return null
  return {
    task: {
      id: taskId(block.id),
      title,
      notes: '',
      status: todo?.checked ? 'done' : 'todo',
      source: 'notion',
      ...(page.url ? { url: page.url } : {}),
      listName: page.title
    },
    target: { kind: 'todo', blockId: block.id }
  }
}

/** Readable text of a page's blocks, for task notes (headings, paragraphs, lists). */
export function blocksText(blocks: NotionBlock[], max = 1500): string {
  const lines: string[] = []
  for (const b of blocks) {
    const body = b[b.type] as { rich_text?: RichText } | undefined
    const text = plain(body?.rich_text)
    if (!text) continue
    lines.push(b.type === 'bulleted_list_item' || b.type === 'numbered_list_item' ? `- ${text}` : text)
    if (lines.join('\n').length >= max) break
  }
  return lines.join('\n').slice(0, max)
}

/** The body to send to mark a task done or not done. */
export function doneUpdate(target: DoneTarget, done: boolean): { path: string; body: unknown } {
  switch (target.kind) {
    case 'todo':
      return { path: `/v1/blocks/${target.blockId}`, body: { to_do: { checked: done } } }
    case 'checkbox':
      return { path: `/v1/pages/${target.pageId}`, body: { properties: { [target.prop]: { checkbox: done } } } }
    case 'status':
      return {
        path: `/v1/pages/${target.pageId}`,
        // Not done again: back to the default option (Notion resets a null status).
        body: { properties: { [target.prop]: { status: done ? { name: target.doneName } : null } } }
      }
  }
}
