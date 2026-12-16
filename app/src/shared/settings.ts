import { z } from 'zod'

export const SettingsSchema = z.object({
  timer: z
    .object({
      studyMinutes: z.number().int().min(1).max(180).default(25),
      breakMinutes: z.number().int().min(1).max(60).default(5),
      longBreakMinutes: z.number().int().min(1).max(120).default(15),
      sessionsBeforeLongBreak: z.number().int().min(1).max(12).default(4)
    })
    .prefault({}),
  pet: z
    .object({
      /** 0–1. */
      barkVolume: z.number().min(0).max(1).default(0.6),
      /** Animations only, no sound. */
      visualOnly: z.boolean().default(false),
      corner: z.enum(['topLeft', 'topRight', 'bottomLeft', 'bottomRight']).default('bottomRight'),
      /** Overlay window size in px (square). */
      size: z.number().int().min(100).max(300).default(160),
      /** Show the pet overlay at all. */
      visible: z.boolean().default(true)
    })
    .prefault({}),
  detection: z
    .object({
      enabled: z.boolean().default(true),
      /** Whole words/phrases (case-insensitive) in titles/apps that count as focus. */
      allowlist: z
        .array(z.string())
        .default(['Visual Studio Code', 'VS Code', 'Notion', 'Acrobat', 'Microsoft Word', 'Word', 'Google Docs']),
      /** Whole words/phrases (case-insensitive) in titles/apps that count as distraction. */
      blocklist: z
        .array(z.string())
        .default(['YouTube', 'Instagram', 'Netflix', 'Discord', 'Reddit', 'Twitter', 'X.com', '/ X', 'Facebook']),
      /** Ask the backend AI to classify titles matching neither list. */
      useAi: z.boolean().default(true)
    })
    .prefault({})
})

export type Settings = z.infer<typeof SettingsSchema>

export const DEFAULT_SETTINGS: Settings = SettingsSchema.parse({})

/** Partial update accepted by settings:set — each section may be partially specified. */
export type SettingsPatch = { [K in keyof Settings]?: Partial<Settings[K]> }
