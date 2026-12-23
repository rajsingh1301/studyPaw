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
    override: 'pet:override',
    /** push: PetSpeech | null — show or hide the pup's speech bubble */
    say: 'pet:say'
  },
  detection: {
    /** push: WindowInfo */
    window: 'detection:window',
    /** push: ClassifiedWindow */
    classified: 'detection:classified',
    /** invoke: () => boolean | null — can window titles be read? (null = not checked / not needed) */
    titlesAvailable: 'detection:titlesAvailable',
    /** push: boolean — titles became readable / unreadable */
    titlesChanged: 'detection:titlesChanged',
    /** invoke: () — open the OS settings page that grants title access (macOS Screen Recording) */
    openPermissionSettings: 'detection:openPermissionSettings',
    /** invoke: () => string[] — sites marked "for study" again and again: offer to always allow them */
    suggestions: 'detection:suggestions',
    /** invoke: (site) => string[] — add the site to the allowlist */
    acceptSuggestion: 'detection:acceptSuggestion',
    /** invoke: (site) => string[] — don't offer it again */
    dismissSuggestion: 'detection:dismissSuggestion',
    /** push: string[] */
    suggestionsChanged: 'detection:suggestionsChanged'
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
  notion: {
    /** invoke: () => NotionStatus */
    status: 'notion:status',
    /** invoke: () => NotionStatus — opens the browser; resolves when connected, cancelled or failed */
    connect: 'notion:connect',
    /** invoke: (key: string) => NotionStatus — connect with the user's own Notion integration key (ntn_…) */
    connectKey: 'notion:connectKey',
    /** invoke: () => NotionStatus — cancel a connect that's waiting for the browser */
    cancelConnect: 'notion:cancelConnect',
    /** invoke: () => NotionStatus — forget the token and Notion tasks on this device */
    disconnect: 'notion:disconnect',
    /** invoke: () => NotionStatus — fetch tasks from Notion now */
    sync: 'notion:sync',
    /** invoke: (url) — open a task's Notion page */
    open: 'notion:open',
    /** push: NotionStatus */
    changed: 'notion:changed'
  },
  ai: {
    /** invoke: (taskId, { force?: boolean }) => AiResult<TaskPlan> — cached unless force or stale */
    planTask: 'ai:planTask',
    /** invoke: (taskId) => TaskPlan | null — cached plan only, never calls the AI */
    getPlan: 'ai:getPlan',
    /** invoke: (taskId, chunkId, done: boolean) => TaskPlan | null — tick a plan chunk off (or back on) */
    setChunkDone: 'ai:setChunkDone',
    /** invoke: () => Agenda | null — today's plan if one was made (never calls the AI) */
    agenda: 'ai:agenda',
    /** invoke: () => AiResult<Agenda> — plan the day now from all open tasks */
    makeAgenda: 'ai:makeAgenda',
    /** push: Agenda | null */
    agendaChanged: 'ai:agendaChanged'
  },
  quiz: {
    /** push: QuizState (to the quiz popup) */
    state: 'quiz:state',
    /** invoke: () => QuizState | null */
    getState: 'quiz:getState',
    /** invoke: (text) — answer to "What did you study?" */
    submitContent: 'quiz:submitContent',
    /** invoke: (questionId, answer: number | string, confidence?: Confidence) — submit an answer */
    answer: 'quiz:answer',
    /** invoke: (questionId) — skip this question (logged) */
    skip: 'quiz:skip',
    /** invoke: (correct: boolean) — self-grade when the AI grader is unreachable */
    selfGrade: 'quiz:selfGrade',
    /** invoke: () — continue after feedback */
    next: 'quiz:next',
    /** invoke: () — try generating again after an error */
    retry: 'quiz:retry',
    /** invoke: () — close the popup; unanswered questions are logged as skipped */
    close: 'quiz:close',
    /** invoke: () => WeakTopic[] */
    weakTopics: 'quiz:weakTopics'
  },
  report: {
    /** invoke: (sessionId?) => SessionReport | null — latest session if no id */
    session: 'report:session',
    /** invoke: () => SessionSummary[] — recent sessions, newest first */
    sessions: 'report:sessions',
    /** invoke: () => WeeklyReport */
    weekly: 'report:weekly',
    /** invoke: (rect {x,y,width,height}, 'copy' | 'save') => {ok, path?} — the share card as a PNG */
    shareImage: 'report:shareImage',
    /** invoke: () => LearningReport — mastery of every quiz topic */
    learning: 'report:learning',
    /** push: SessionSummary — a session summary was saved or updated */
    changed: 'report:changed'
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
