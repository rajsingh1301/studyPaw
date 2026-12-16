import { z } from 'zod'

export const SettingsSchema = z.object({
  ui: z
    .object({
      /** First-run onboarding finished (or skipped). */
      onboarded: z.boolean().default(false),
      /** Show debug panels (mood preview, live detection). */
      developerMode: z.boolean().default(false)
    })
    .prefault({}),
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
      visible: z.boolean().default(true),
      /** Keep the pet on screen while the timer is idle (otherwise it hides). */
      alwaysShow: z.boolean().default(false)
    })
    .prefault({}),
  detection: z
    .object({
      enabled: z.boolean().default(true),
      /** Whole words/phrases (case-insensitive) in titles/apps that count as focus. */
      allowlist: z
        .array(z.string())
        .default([
          'Visual Studio Code',
          'VS Code',
          'Cursor',
          'Xcode',
          'Terminal',
          'iTerm2',
          'Warp',
          'Windows Terminal',
          'PowerShell',
          'Notion',
          'Acrobat',
          'Microsoft Word',
          'Word',
          'Google Docs'
        ]),
      /** Whole words/phrases (case-insensitive) in titles/apps that count as distraction. */
      blocklist: z
        .array(z.string())
        .default(['Instagram', 'Netflix', 'Discord', 'Twitter', 'X.com', '/ X', 'Facebook']),
      /**
       * Sites that can be study or not (a YouTube lecture vs. cat videos): the AI
       * decides from the title. Without AI they count as distraction.
       */
      ambiguous: z.array(z.string()).default(['YouTube', 'Reddit']),
      /** Ask the backend AI to classify titles matching neither list. */
      useAi: z.boolean().default(true)
    })
    .prefault({}),
  /** How the pet reacts to a distraction during study. Times are seconds since the distraction began. */
  escalation: z
    .object({
      suspiciousAfterSec: z.number().int().min(1).max(600).default(5),
      frowningAfterSec: z.number().int().min(1).max(600).default(10),
      growlingAfterSec: z.number().int().min(1).max(600).default(15),
      barkingAfterSec: z.number().int().min(1).max(600).default(20),
      /** Once barking, bark again every N seconds. */
      barkRepeatSec: z.number().int().min(3).max(300).default(10),
      /** After returning to focus, calm down one mood step every N seconds. */
      calmStepSec: z.number().int().min(1).max(30).default(2),
      /** A happy wag every N minutes of unbroken focus (0 = never). */
      focusWagMinutes: z.number().int().min(0).max(120).default(10)
    })
    .refine(
      (e) => e.suspiciousAfterSec < e.frowningAfterSec && e.frowningAfterSec < e.growlingAfterSec && e.growlingAfterSec < e.barkingAfterSec,
      { message: 'Escalation times must increase: suspicious < frowning < growling < barking' }
    )
    .prefault({})
})

export type Settings = z.infer<typeof SettingsSchema>

export const DEFAULT_SETTINGS: Settings = SettingsSchema.parse({})

/** Partial update accepted by settings:set — each section may be partially specified. */
export type SettingsPatch = { [K in keyof Settings]?: Partial<Settings[K]> }
