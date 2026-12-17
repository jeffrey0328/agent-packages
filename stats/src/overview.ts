import { activeMs, isFinished, summarize, type Step } from "./calc"
import { describeTurn, groupTurns, summarizeTurns, type Marker, type TurnOverview, type TurnRow } from "./turn"

// One assistant message, with the session it came from. Subagent rounds carry `source`, like in the routed panel.
export type Round = Step & { sessionID: string }

// A root session with all its descendants. `updatedAt` is the family's last activity: the newest `time.updated` among
// the root and every descendant. `markers` are the prompts and idle markers of the root session, which bound its turns.
// `projectID` and `directory` come from the root session; a worktree keeps its project's id.
export type Conversation = {
  id: string
  title?: string
  projectID?: string
  directory?: string
  updatedAt: number
  rounds: Round[]
  markers: Marker[]
}

export type ConversationRow = {
  id: string
  shortID: string
  lastActive: number
  model?: string
  rounds: number
  subRounds: number
  tokensPerSecond?: number
  totalMs: number
  modelMs: number
  toolMs: number
  input?: number
  generated?: number
  cacheRead?: number
  cacheWrite?: number
  hitRate?: number
}

export type RoundRow = TurnRow & { conversationID: string; shortID: string }

export type AllOverview = TurnOverview & { conversations: number; activeMs: number }

export type ProjectRow = TurnOverview & {
  projectID: string
  directory?: string
  conversations: number
  lastActive: number
}

// One row per project: the conversations grouped by their root session's project, summed like the overview.
// A conversation without a project id falls back to its directory, and one without either joins the unknown group.
export function projectRows(conversations: readonly Conversation[], now: number): ProjectRow[] {
  const groups = new Map<string, Conversation[]>()

  for (const conversation of conversations) {
    const key = conversation.projectID ?? conversation.directory ?? ""
    const group = groups.get(key)

    if (group) group.push(conversation)
    else groups.set(key, [conversation])
  }

  return [...groups]
    .map(([projectID, list]) => {
      const byActivity = list.toSorted((a, b) => b.updatedAt - a.updatedAt)

      return {
        ...summarizeTurns(list.flatMap(turnsOf), now),
        projectID,
        // The most recently active conversation's directory represents the group.
        directory: byActivity.find((conversation) => conversation.directory !== undefined)?.directory,
        conversations: list.length,
        lastActive: byActivity[0].updatedAt,
      }
    })
    .toSorted((a, b) => b.totalMs - a.totalMs || b.rounds - a.rounds)
}

// Group individual calls: one turn can involve several models running in parallel.
export function modelRows(steps: readonly Step[], now: number) {
  const groups = new Map<string, Step[]>()
  for (const step of steps) {
    const group = groups.get(step.model)
    if (group) group.push(step)
    else groups.set(step.model, [step])
  }

  return [...groups].map(([model, calls]) => {
    const summary = summarize(calls, now)
    const measured = calls.some(isFinished)
    return {
      ...summary,
      model,
      input: measured ? summary.input : undefined,
      generated: measured ? summary.generated : undefined,
      cacheRead: measured ? summary.cacheRead : undefined,
    }
  }).toSorted((a, b) => b.rounds - a.rounds)
}

export function conversationRow(conversation: Conversation, now: number): ConversationRow {
  const summary = summarizeTurns(turnsOf(conversation), now)
  // Token totals come from finished rounds only; with none, they are unknown, not zero, as in a round's own cells.
  const measured = conversation.rounds.some(isFinished)

  return {
    id: conversation.id,
    shortID: shortIDOf(conversation.id),
    lastActive: conversation.updatedAt,
    model: modelLabel(conversation.rounds),
    rounds: summary.rounds,
    subRounds: summary.subRounds,
    tokensPerSecond: summary.tokensPerSecond,
    totalMs: summary.totalMs,
    modelMs: summary.modelMs,
    toolMs: summary.toolMs,
    input: measured ? summary.input : undefined,
    generated: measured ? summary.generated : undefined,
    cacheRead: measured ? summary.cacheRead : undefined,
    cacheWrite: measured ? summary.cacheWrite : undefined,
    hitRate: summary.hitRate,
  }
}

export function roundRows(conversations: readonly Conversation[], now: number): RoundRow[] {
  return conversations
    .flatMap((conversation) => {
      const shortID = shortIDOf(conversation.id)

      return turnsOf(conversation).map((turn) => ({
        ...describeTurn(turn, now),
        conversationID: conversation.id,
        shortID,
      }))
    })
    .toSorted((a, b) => b.createdAt - a.createdAt)
}

export function overviewOf(conversations: readonly Conversation[], now: number): AllOverview {
  return {
    ...summarizeTurns(conversations.flatMap(turnsOf), now),
    conversations: conversations.length,
    activeMs: activeMs(conversations.flatMap((conversation) => conversation.rounds), now),
  }
}

export function orderConversations(conversations: readonly Conversation[]) {
  return conversations.toSorted((a, b) => b.updatedAt - a.updatedAt)
}

function turnsOf(conversation: Conversation) {
  return groupTurns(conversation.rounds, conversation.markers)
}

function shortIDOf(id: string) {
  return id.slice(-8)
}

// The most used model; a tie goes to the model used first. ` +N` counts the other distinct models.
function modelLabel(rounds: readonly Step[]) {
  const counts = new Map<string, number>()

  rounds.forEach((round) => counts.set(round.model, (counts.get(round.model) ?? 0) + 1))

  const ranked = [...counts].toSorted(([, a], [, b]) => b - a)
  const top = ranked.at(0)

  if (top === undefined) return undefined

  const others = ranked.length - 1

  return others === 0 ? top[0] : `${top[0]} +${others}`
}
