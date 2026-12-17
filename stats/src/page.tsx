import { createMemo, createSignal, For, onCleanup, Show } from "solid-js"
import { createKeyed, usePlugin, type ServerRef } from "@opencode/plugin/gui"
import { Card } from "./card"
import { createStatsFormatter } from "./format"
import { createRecordCache, followRoots, loadConversations, type Root } from "./loader"
import { conversationRow, modelRows, orderConversations, overviewOf, projectRows, roundRows, type Conversation, type ProjectRow } from "./overview"
import { changeRange, inRange, localTime, periods, recentRange } from "./range"

const firstPage = 50
const restPage = 200
const roundPage = 200

type View = "conversations" | "projects" | "models" | "rounds"

export default function StatsPage() {
  const ctx = usePlugin()
  const formatter = createMemo(() => createStatsFormatter(ctx.locale.locale()))
  const cache = createRecordCache()
  const [view, setView] = createSignal<View>("conversations")
  const [extent, setExtent] = createSignal<"first" | "all">("first")
  const [loaded, setConversations] = createSignal<Conversation[]>([])
  const [range, setRange] = createSignal(recentRange(0, Date.now()))
  const conversations = createMemo(() => inRange(loaded(), range()))
  const [status, setStatus] = createSignal<"idle" | "loading" | "done">("idle")
  const [progress, setProgress] = createSignal({ done: 0, total: 0 })
  const [failed, setFailed] = createSignal(0)
  const [listFailed, setListFailed] = createSignal(false)
  const [next, setNext] = createSignal<string | undefined>(undefined)
  const [shown, setShown] = createSignal(roundPage)
  const [now, setNow] = createSignal(Date.now())
  const [projectLabels, setProjectLabels] = createSignal<Map<string, string>>(new Map())

  const server = () =>
    ctx.servers
      .list()
      .map((id) => ctx.servers.get(id))
      .find((ref) => ref?.builtin)

  let abort: AbortController | undefined
  let listed = 0
  let done = 0
  let failedCount = 0

  // Loads one page of roots, in the same cache, as the progress counts it: `total` is the roots listed so far.
  const processPage = (ref: ServerRef, signal: AbortSignal) => async (roots: Root[]) => {
    const base = done

    listed += roots.length
    setProgress({ done: base, total: listed })

    const result = await loadConversations({
      api: ref.client,
      roots,
      cache,
      signal,
      limit: 4,
      onConversation: (conversation) => setConversations((list) => [...list, conversation]),
      onProgress: (step) => setProgress({ done: base + step.done, total: listed }),
    })

    done = base + roots.length
    failedCount += result.failed.length
    setFailed(failedCount)
  }

  const start = (ref: ServerRef, all: boolean) => {
    abort?.abort()

    const controller = new AbortController()
    const signal = controller.signal

    abort = controller
    listed = 0
    done = 0
    failedCount = 0
    setConversations([])
    setFailed(0)
    setListFailed(false)
    setProgress({ done: 0, total: 0 })
    setNext(undefined)
    setExtent(all ? "all" : "first")
    setStatus("loading")

    void (async () => {
      const first = await followRoots({
        api: ref.client,
        limit: firstPage,
        pages: 1,
        signal,
        onPage: processPage(ref, signal),
      })
      const rest =
        (all || extent() === "all") && first.next !== undefined
          ? await followRoots({
              api: ref.client,
              limit: restPage,
              cursor: first.next,
              signal,
              onPage: processPage(ref, signal),
            })
          : first

      if (signal.aborted) return

      setNext(rest.next)
      setStatus("done")
    })().catch(() => {
      if (signal.aborted) return

      setListFailed(true)
      setStatus("done")
    })
  }

  // Loads when the builtin server is listed, and aborts the load when the server goes away or the page unmounts.
  createKeyed(server, (ref) => {
    start(ref, extent() === "all")
    onCleanup(() => abort?.abort())

    // Project names for the by-project view; without them the rows fall back to the directory name.
    void ref.client.project
      .list()
      .then((projects) =>
        setProjectLabels(
          new Map(projects.map((project): [string, string] => [project.id, project.name ?? baseName(project.canonical) ?? project.id])),
        ),
      )
      .catch(() => {})
  })

  const showAll = () => {
    const ref = server()
    const cursor = next()

    if (!ref || cursor === undefined) return

    const controller = new AbortController()
    const signal = controller.signal

    abort?.abort()
    abort = controller
    setExtent("all")
    setNext(undefined)
    setStatus("loading")

    void followRoots({ api: ref.client, limit: restPage, cursor, signal, onPage: processPage(ref, signal) })
      .then((rest) => {
        if (signal.aborted) return

        setNext(rest.next)
        setStatus("done")
      })
      .catch(() => {
        if (signal.aborted) return

        setListFailed(true)
        setStatus("done")
      })
  }

  const overview = createMemo(() => overviewOf(conversations(), now()))
  const running = createMemo(() => overview().running > 0)

  // Ticks the live figures while a round runs, as the panel does.
  createKeyed(running, () => {
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 1000)
    onCleanup(() => clearInterval(timer))
  })

  const conversationRows = createMemo(() =>
    view() === "conversations" ? orderConversations(conversations()).map((conversation) => conversationRow(conversation, now())) : [],
  )

  const rounds = createMemo(() => view() === "rounds" ? roundRows(conversations(), now()) : [])
  const projects = createMemo(() => view() === "projects" ? projectRows(conversations(), now()) : [])
  const models = createMemo(() => view() === "models"
    ? modelRows(conversations().flatMap((conversation) => conversation.rounds), now())
    : [])

  const projectLabel = (row: ProjectRow) =>
    projectLabels().get(row.projectID) ?? baseName(row.directory) ?? (row.projectID === "" ? ctx.t("projects.unknown") : row.projectID)

  const ensureAll = () => {
    if (extent() === "all") return
    if (status() === "loading") setExtent("all")
    else showAll()
  }

  const selectPeriod = (days: number) => {
    setRange(recentRange(days, Date.now()))
    setShown(roundPage)
    if (days) ensureAll()
  }

  const editTime = (field: "start" | "end", input: HTMLInputElement) => {
    const at = new Date(input.value).getTime()
    if (Number.isFinite(at)) {
      setRange(changeRange(range(), field, at))
      setShown(roundPage)
    }
    input.value = localTime(range()[field])
  }

  const refresh = () => {
    const ref = server()

    if (ref) start(ref, extent() === "all")
  }

  return (
    <div class="oc-stats-root" data-scrollable>
      <div class="oc-stats-content">
        <div class="oc-stats-page-head">
          <div class="oc-stats-titlebar">
            <span class="oc-stats-title">{ctx.t("page.title")}</span>
            <span classList={{ "oc-stats-dot": true, "oc-stats-dot-live": running() }} />
          </div>
          <div class="oc-stats-toolbar">
            <div class="oc-stats-segment" role="group" aria-label={ctx.t("page.view.label")}>
              <button
                type="button"
                classList={{
                  "oc-stats-segment-option": true,
                  "oc-stats-segment-on": view() === "conversations",
                }}
                aria-pressed={view() === "conversations"}
                onClick={() => setView("conversations")}
              >
                {ctx.t("page.view.conversations")}
              </button>
              <button
                type="button"
                classList={{ "oc-stats-segment-option": true, "oc-stats-segment-on": view() === "projects" }}
                aria-pressed={view() === "projects"}
                onClick={() => {
                  setView("projects")
                  ensureAll()
                }}
              >
                {ctx.t("page.view.projects")}
              </button>
              <button
                type="button"
                classList={{ "oc-stats-segment-option": true, "oc-stats-segment-on": view() === "models" }}
                aria-pressed={view() === "models"}
                onClick={() => {
                  setView("models")
                  ensureAll()
                }}
              >
                {ctx.t("page.view.models")}
              </button>
              <button
                type="button"
                classList={{
                  "oc-stats-segment-option": true,
                  "oc-stats-segment-on": view() === "rounds",
                }}
                aria-pressed={view() === "rounds"}
                onClick={() => setView("rounds")}
              >
                {ctx.t("page.view.rounds")}
              </button>
            </div>
            <ctx.ui.IconButton
              icon="refresh"
              label={ctx.t("page.refresh")}
              busy={status() === "loading"}
              onClick={refresh}
            />
          </div>
        </div>

        <div class="oc-stats-toolbar oc-stats-range">
          <div class="oc-stats-segment" role="group" aria-label={ctx.t("range.label")}>
            <For each={periods}>{(period) => (
              <button type="button"
                classList={{ "oc-stats-segment-option": true, "oc-stats-segment-on": range().days === period.days }}
                aria-pressed={range().days === period.days}
                onClick={() => selectPeriod(period.days)}>
                {ctx.t(period.label)}
              </button>
            )}</For>
          </div>
          <Show when={range().days > 0}>
            <label>{ctx.t("range.start")}
              <input type="datetime-local" step="60" value={localTime(range().start)}
                onChange={(event) => editTime("start", event.currentTarget)} />
            </label>
            <label>{ctx.t("range.end")}
              <input type="datetime-local" step="60" value={localTime(range().end)}
                onChange={(event) => editTime("end", event.currentTarget)} />
            </label>
            <span class="oc-stats-muted">{ctx.t("range.limit", { days: range().days })}</span>
          </Show>
        </div>

        <div class="oc-stats-cards oc-stats-page-cards">
          <Card
            label={ctx.t("page.cards.conversations.label")}
            value={ctx.t("page.cards.conversations.value", {
              conversations: formatter().count(overview().conversations),
              rounds: formatter().count(overview().rounds),
            })}
            sub={ctx.t("page.cards.conversations.sub", { rate: formatter().rate1(overview().tokensPerSecond) })}
            tone="accent"
          />
          <Card
            label={ctx.t("page.cards.time.label")}
            value={formatter().duration(overview().totalMs)}
            sub={ctx.t("page.cards.time.sub", {
              avg: formatter().duration(overview().avgMs),
              model: formatter().duration(overview().modelMs),
              tool: formatter().duration(overview().toolMs),
            })}
          />
          <Card
            label={ctx.t("cards.tokens.label")}
            value={ctx.t("cards.tokens.value", {
              input: formatter().count(overview().input),
              output: formatter().count(overview().generated),
            })}
            sub={ctx.t("cards.tokens.sub", { total: formatter().count(overview().totalInput) })}
          />
          <Card
            label={ctx.t("page.cards.hit.label")}
            value={formatter().percent(overview().hitRate)}
            sub={ctx.t("cards.hit.sub", { cacheRead: formatter().count(overview().cacheRead) })}
            tone="success"
          />
        </div>

        <div class="oc-stats-section">
          <div class="oc-stats-section-head">
            <div class="oc-stats-status">
              <Show when={status() === "loading"}>
                <span class="oc-stats-muted">
                  {ctx.t("page.progress", { done: progress().done, total: progress().total })}
                </span>
              </Show>
              <Show when={failed() > 0}>
                <span class="oc-stats-muted">{ctx.plural("page.failed", failed())}</span>
              </Show>
              <Show when={listFailed()}>
                <span class="oc-stats-muted">{ctx.t("page.listFailed")}</span>
              </Show>
            </div>
            <Show when={next() !== undefined}>
              <ctx.ui.Button variant="ghost-muted" size="small" onClick={showAll}>
                {ctx.t("page.showAll")}
              </ctx.ui.Button>
            </Show>
          </div>

          <Show
            when={conversations().length > 0}
            fallback={<div class="oc-stats-muted">{ctx.t(status() !== "done" ? "page.loading" : range().days ? "range.empty" : "page.empty")}</div>}
          >
            <Show when={view() === "conversations"}>
              <div class="oc-stats-table-wrap">
                <table class="oc-stats-table">
                  <thead>
                    <tr>
                      <th scope="col">{ctx.t("page.col.lastActive")}</th>
                      <th scope="col">{ctx.t("page.col.conversation")}</th>
                      <th scope="col">{ctx.t("page.col.model")}</th>
                      <th scope="col" class="oc-stats-num">
                        {ctx.t("page.col.rounds")}
                      </th>
                      <th scope="col" class="oc-stats-num">
                        {ctx.t("page.col.rate")}
                      </th>
                      <th scope="col" class="oc-stats-num">
                        {ctx.t("page.col.time")}
                      </th>
                      <th scope="col" class="oc-stats-num">
                        {ctx.t("page.col.tokens")}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <For each={conversationRows()}>
                      {(row) => (
                        <tr>
                          <td>{formatter().dateTime(row.lastActive)}</td>
                          <td class="oc-stats-mono" title={row.id}>
                            {row.shortID}
                          </td>
                          <td>
                            <span class="oc-stats-cell-model">{row.model ?? "—"}</span>
                          </td>
                          <td class="oc-stats-num">{formatter().count(row.rounds)}</td>
                          <td class="oc-stats-num">
                            {ctx.t("cards.rate.value", { rate: formatter().rate1(row.tokensPerSecond) })}
                          </td>
                          <td class="oc-stats-num">
                            {formatter().duration(row.totalMs)}
                            <span class="oc-stats-cell-sub">
                              {formatter().duration(row.modelMs)} / {formatter().duration(row.toolMs)}
                            </span>
                          </td>
                          <td class="oc-stats-num">
                            {formatter().count(row.input)} / {formatter().count(row.generated)} /{" "}
                            {formatter().count(row.cacheRead)}
                            <span class="oc-stats-cell-sub">{formatter().percent(row.hitRate)}</span>
                          </td>
                        </tr>
                      )}
                    </For>
                  </tbody>
                </table>
              </div>
            </Show>

            <Show when={view() === "projects"}>
              <Show when={projects().length} fallback={<div class="oc-stats-muted">{ctx.t("rounds.empty")}</div>}>
                <div class="oc-stats-table-wrap">
                  <table class="oc-stats-table">
                    <thead>
                      <tr>
                        <th scope="col">{ctx.t("page.col.project")}</th>
                        <th scope="col" class="oc-stats-num">{ctx.t("page.col.conversations")}</th>
                        <th scope="col" class="oc-stats-num">{ctx.t("page.col.rounds")}</th>
                        <th scope="col" class="oc-stats-num">{ctx.t("page.col.rate")}</th>
                        <th scope="col" class="oc-stats-num">{ctx.t("page.col.time")}</th>
                        <th scope="col" class="oc-stats-num" title={ctx.t("page.col.active.sub")}>{ctx.t("page.col.active")}</th>
                        <th scope="col" class="oc-stats-num">{ctx.t("page.col.io")}</th>
                        <th scope="col" class="oc-stats-num">{ctx.t("page.col.cache")}</th>
                        <th scope="col">{ctx.t("page.col.lastActive")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      <For each={projects()}>{(row) => (
                        <tr>
                          <td>
                            <span class="oc-stats-cell-model" title={row.directory ?? row.projectID}>
                              {projectLabel(row)}
                            </span>
                            <Show when={row.directory}>
                              {(directory) => (
                                <span class="oc-stats-cell-sub oc-stats-cell-model" title={directory()}>
                                  {directory()}
                                </span>
                              )}
                            </Show>
                          </td>
                          <td class="oc-stats-num">{formatter().count(row.conversations)}</td>
                          <td class="oc-stats-num">{formatter().count(row.rounds)}</td>
                          <td class="oc-stats-num">{ctx.t("cards.rate.value", { rate: formatter().rate1(row.tokensPerSecond) })}</td>
                          <td class="oc-stats-num">
                            {formatter().duration(row.totalMs)}
                            <span class="oc-stats-cell-sub">
                              {formatter().duration(row.modelMs)} / {formatter().duration(row.toolMs)}
                            </span>
                          </td>
                          <td class="oc-stats-num">{formatter().duration(row.activeMs)}</td>
                          <td class="oc-stats-num">{formatter().count(row.input)} / {formatter().count(row.generated)}</td>
                          <td class="oc-stats-num">{formatter().count(row.cacheRead)} ({formatter().percent(row.hitRate)})</td>
                          <td>{formatter().dateTime(row.lastActive)}</td>
                        </tr>
                      )}</For>
                    </tbody>
                  </table>
                </div>
              </Show>
            </Show>

            <Show when={view() === "models"}>
              <Show when={models().length} fallback={<div class="oc-stats-muted">{ctx.t("rounds.empty")}</div>}>
                <div class="oc-stats-table-wrap">
                  <table class="oc-stats-table">
                    <thead>
                      <tr>
                        <th scope="col">{ctx.t("page.col.model")}</th>
                        <th scope="col" class="oc-stats-num">{ctx.t("models.calls")}</th>
                        <th scope="col" class="oc-stats-num">{ctx.t("page.col.rate")}</th>
                        <th scope="col" class="oc-stats-num">{ctx.t("models.time")} ({ctx.t("round.modelTools")})</th>
                        <th scope="col" class="oc-stats-num">{ctx.t("page.col.io")}</th>
                        <th scope="col" class="oc-stats-num">{ctx.t("page.col.cache")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      <For each={models()}>{(row) => (
                        <tr>
                          <td>{row.model}</td>
                          <td class="oc-stats-num">{formatter().count(row.rounds)}</td>
                          <td class="oc-stats-num">{ctx.t("cards.rate.value", { rate: formatter().rate1(row.tokensPerSecond) })}</td>
                          <td class="oc-stats-num">
                            {formatter().duration(row.totalMs)}
                            <span class="oc-stats-cell-sub">
                              {formatter().duration(row.modelMs)} / {formatter().duration(row.toolMs)}
                            </span>
                          </td>
                          <td class="oc-stats-num">{formatter().count(row.input)} / {formatter().count(row.generated)}</td>
                          <td class="oc-stats-num">{formatter().count(row.cacheRead)} ({formatter().percent(row.hitRate)})</td>
                        </tr>
                      )}</For>
                    </tbody>
                  </table>
                </div>
              </Show>
            </Show>

            <Show when={view() === "rounds"}>
              <Show when={rounds().length > 0} fallback={<div class="oc-stats-muted">{ctx.t("rounds.empty")}</div>}>
                <div class="oc-stats-table-wrap">
                  <table class="oc-stats-table">
                    <thead>
                      <tr>
                        <th scope="col">{ctx.t("page.col.roundTime")}</th>
                        <th scope="col">{ctx.t("page.col.conversation")}</th>
                        <th scope="col">{ctx.t("page.col.model")}</th>
                        <th scope="col" class="oc-stats-num">
                          {ctx.t("page.col.roundRate")}
                        </th>
                        <th scope="col" class="oc-stats-num">
                          {ctx.t("page.col.time")}
                        </th>
                        <th scope="col" class="oc-stats-num">
                          {ctx.t("page.col.io")}
                        </th>
                        <th scope="col" class="oc-stats-num">
                          {ctx.t("page.col.cache")}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <For each={rounds().slice(0, shown())}>
                        {(row) => (
                          <tr>
                            <td>{formatter().dateTime(row.createdAt)}</td>
                            <td class="oc-stats-mono" title={row.conversationID}>
                              {row.shortID}
                            </td>
                            <td>
                              <span class="oc-stats-cell-model">
                                {row.model}
                                <Show when={row.subagents > 0}>
                                  <span class="oc-stats-source">{ctx.plural("turn.subagents", row.subagents)}</span>
                                </Show>
                              </span>
                            </td>
                            <td class="oc-stats-num">
                              {ctx.t("cards.rate.value", { rate: formatter().rate2(row.tokensPerSecond) })}
                            </td>
                            <td class="oc-stats-num">
                              {formatter().duration(row.totalMs)}
                              <span class="oc-stats-cell-sub">
                                {formatter().duration(row.modelMs)} / {formatter().duration(row.toolMs)}
                              </span>
                            </td>
                            <td class="oc-stats-num">
                              {formatter().count(row.input)} / {formatter().count(row.generated)}
                            </td>
                            <td class="oc-stats-num">
                              {formatter().count(row.cacheRead)}
                              <span class="oc-stats-cell-sub">{formatter().percent(row.hitRate)}</span>
                            </td>
                          </tr>
                        )}
                      </For>
                    </tbody>
                  </table>
                </div>
                <Show when={rounds().length > shown()}>
                  <div class="oc-stats-more">
                    <ctx.ui.Button
                      variant="ghost-muted"
                      size="small"
                      onClick={() => setShown((count) => count + roundPage)}
                    >
                      {ctx.t("page.showMore")}
                    </ctx.ui.Button>
                    <span class="oc-stats-muted">
                      {ctx.t("page.roundsShown", { shown: shown(), total: rounds().length })}
                    </span>
                  </div>
                </Show>
              </Show>
            </Show>
          </Show>
        </div>
      </div>
    </div>
  )
}

// The last segment of a path, on either separator; a worktree's directory names its project when no name is set.
function baseName(path: string | undefined) {
  return path?.split(/[\\/]/).filter(Boolean).at(-1)
}
