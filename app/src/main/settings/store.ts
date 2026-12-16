import { DEFAULT_SETTINGS, SettingsSchema, type Settings, type SettingsPatch } from '@shared/settings'
import { bus } from '../eventBus'
import { dataPath, readJson, writeJson } from '../storage/jsonFile'

const FILE = 'settings.json'
let cache: Settings | undefined

/** Current settings. Missing/invalid fields fall back to defaults. */
export function getSettings(): Settings {
  if (!cache) {
    const parsed = SettingsSchema.safeParse(readJson(dataPath(FILE)) ?? {})
    cache = parsed.success ? parsed.data : structuredClone(DEFAULT_SETTINGS)
  }
  return cache
}

/** Merge a partial update (one level deep per section), validate, persist, broadcast. */
export function setSettings(patch: SettingsPatch): Settings {
  const current = getSettings()
  // Merge every section generically so new sections are never dropped.
  const merged: Record<string, unknown> = { ...current }
  for (const key of Object.keys(current) as (keyof Settings)[]) {
    if (patch[key]) merged[key] = { ...current[key], ...patch[key] }
  }
  const next = SettingsSchema.parse(merged)
  writeJson(dataPath(FILE), next)
  cache = next
  bus.emit('settings:changed', next)
  return next
}
