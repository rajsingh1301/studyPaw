/**
 * All IPC channel names. Never hard-code a channel string anywhere else.
 *
 * Direction legend:
 *   invoke  = renderer -> main request/response (ipcRenderer.invoke / ipcMain.handle)
 *   push    = main -> renderer/overlay broadcast (webContents.send / ipcRenderer.on)
 */
export const IPC = {
  timer: {
    /** push: TimerState */
    state: 'timer:state',
    /** invoke: () => TimerState */
    get: 'timer:get',
    /** invoke */
    start: 'timer:start',
    pause: 'timer:pause',
    resume: 'timer:resume',
    reset: 'timer:reset',
    skip: 'timer:skip'
  },
  pet: {
    /** push: PetMood */
    setMood: 'pet:setMood',
    /** push: Accessory[] (equipped) */
    accessories: 'pet:accessories',
    /** invoke: () => AllowResult — user pressed "This is for study" */
    allowCurrent: 'pet:allowCurrent',
    /** push: OverrideEvent */
    override: 'pet:override'
  },
  detection: {
    /** push: WindowInfo */
    window: 'detection:window',
    /** push: ClassifiedWindow */
    classified: 'detection:classified'
  },
  distraction: {
    /** push: DistractionEvent */
    event: 'distraction:event'
  },
  settings: {
    /** invoke: () => Settings */
    get: 'settings:get',
    /** invoke: (patch: SettingsPatch) => Settings */
    set: 'settings:set',
    /** push: Settings */
    changed: 'settings:changed'
  },
  tasks: {
    list: 'tasks:list',
    get: 'tasks:get',
    create: 'tasks:create',
    update: 'tasks:update',
    delete: 'tasks:delete',
    markDone: 'tasks:markDone',
    /** push: Task[] */
    changed: 'tasks:changed',
    /** invoke: () => CurrentTask */
    getCurrent: 'tasks:getCurrent',
    /** invoke: (CurrentTask) => CurrentTask */
    setCurrent: 'tasks:setCurrent',
    /** push: CurrentTask */
    currentChanged: 'tasks:currentChanged'
  },
  ai: {
    /** invoke: (taskId, { force?: boolean }) => AiResult<TaskPlan> — cached unless force or stale */
    planTask: 'ai:planTask',
    /** invoke: (taskId) => TaskPlan | null — cached plan only, never calls the AI */
    getPlan: 'ai:getPlan',
    /** invoke: (WindowInfo) => Classification */
    classify: 'ai:classify'
  },
  quiz: {
    /** invoke: (sessionId) => QuizQuestion[] */
    generate: 'quiz:generate',
    /** invoke: (questionId, answer) => QuizResult */
    answer: 'quiz:answer',
    /** invoke: () => string[] */
    weakTopics: 'quiz:weakTopics',
    /** push: QuizQuestion[] (break started, quiz ready) */
    ready: 'quiz:ready'
  },
  report: {
    /** invoke: (sessionId) => SessionSummary | undefined */
    session: 'report:session',
    /** invoke: () => SessionSummary[] (last 7 days) */
    weekly: 'report:weekly'
  },
  rewards: {
    /** invoke: () => RewardsState */
    get: 'rewards:get',
    /** invoke: (Accessory[]) => RewardsState */
    equip: 'rewards:equip',
    /** push: RewardsState */
    changed: 'rewards:changed'
  }
} as const

type Leaves<T> = T extends string ? T : { [K in keyof T]: Leaves<T[K]> }[keyof T]
export type IpcChannel = Leaves<typeof IPC>
