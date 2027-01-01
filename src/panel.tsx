import {
  atom,
  Badge,
  Box,
  Button,
  Callout,
  EmptyState,
  Heading,
  Input,
  KeyValue,
  Markdown,
  plugin,
  read,
  RelativeTime,
  Row,
  Select,
  set,
  Spinner,
  Stack,
  Text,
  Textarea,
  type PanelContext
} from 'orca'
import type { AsanaProject, AsanaTask } from './protocol'

const projectsAtom = atom<AsanaProject[]>([])
const selectedProjectAtom = atom<string>('')
const tasksAtom = atom<AsanaTask[]>([])
const loadingAtom = atom<boolean>(true)
const searchQueryAtom = atom<string>('')
// Default to open if there are open tasks, otherwise all/closed
const statusFilterAtom = atom<'open' | 'closed' | 'all'>('all')

// Navigation state: null means list view, string (gid) means task detail view
const activeTaskGidAtom = atom<string | null>(null)
const taskDetailAtom = atom<AsanaTask | null>(null)
const loadingDetailAtom = atom<boolean>(false)
const actionFeedbackAtom = atom<string | null>(null)

// Comment input & sending state
const newCommentTextAtom = atom<string>('')
const sendingCommentAtom = atom<boolean>(false)

async function fetchProjects() {
  set(loadingAtom, true)
  try {
    const res = await plugin.request('asana.getProjects')
    set(projectsAtom, res.projects)
    if (res.activeProject) {
      set(selectedProjectAtom, res.activeProject)
      await fetchTasks(res.activeProject)
    } else if (res.projects.length > 0) {
      const first = res.projects[0].gid
      set(selectedProjectAtom, first)
      await fetchTasks(first)
    } else {
      set(loadingAtom, false)
    }
  } catch {
    set(loadingAtom, false)
  }
}

async function fetchTasks(projectGid: string) {
  set(loadingAtom, true)
  try {
    const res = await plugin.request('asana.getTasks', { projectGid })
    set(tasksAtom, res.tasks)
  } finally {
    set(loadingAtom, false)
  }
}

async function openTaskDetail(task: AsanaTask) {
  set(activeTaskGidAtom, task.gid)
  set(taskDetailAtom, task)
  set(loadingDetailAtom, true)
  set(actionFeedbackAtom, null)
  try {
    const res = await plugin.request('asana.getTaskDetail', { taskGid: task.gid })
    if (res.task) {
      set(taskDetailAtom, res.task)
    }
  } finally {
    set(loadingDetailAtom, false)
  }
}

async function sendComment(taskGid: string) {
  const text = read(newCommentTextAtom).trim()
  if (!text) return
  set(sendingCommentAtom, true)
  try {
    const res = await plugin.request('asana.addComment', { taskGid, text })
    if (res.ok && res.comment) {
      set(newCommentTextAtom, '')
      const currentDetail = read(taskDetailAtom)
      if (currentDetail) {
        const comments = [...(currentDetail.comments ?? []), res.comment]
        set(taskDetailAtom, { ...currentDetail, comments })
      }
      set(actionFeedbackAtom, 'Komentar berhasil ditambahkan.')
    }
  } finally {
    set(sendingCommentAtom, false)
  }
}

async function toggleTaskStatus(task: AsanaTask) {
  const newStatus = !task.completed
  const res = await plugin.request('asana.toggleComplete', {
    taskGid: task.gid,
    completed: newStatus
  })
  if (res.ok) {
    const updated = { ...task, completed: res.completed }
    set(taskDetailAtom, updated)
    // Update local tasks list
    const currentTasks = read(tasksAtom)
    set(
      tasksAtom,
      currentTasks.map((t) => (t.gid === task.gid ? { ...t, completed: res.completed } : t))
    )
    set(
      actionFeedbackAtom,
      res.completed ? 'Task ditandai Selesai (Completed)' : 'Task dibuka kembali (Reopened)'
    )
  }
}

export function setup(ctx: PanelContext): void {
  void fetchProjects()
}

export default function AsanaPanel() {
  const activeTaskGid = read(activeTaskGidAtom)
  const taskDetail = read(taskDetailAtom)
  const loadingDetail = read(loadingDetailAtom)
  const feedback = read(actionFeedbackAtom)
  const newCommentText = read(newCommentTextAtom)
  const sendingComment = read(sendingCommentAtom)

  const projects = read(projectsAtom)
  const selectedProj = read(selectedProjectAtom)
  const tasks = read(tasksAtom)
  const loading = read(loadingAtom)
  const searchQuery = read(searchQueryAtom).toLowerCase().trim()
  const statusFilter = read(statusFilterAtom)

  // ==========================================
  // DETAIL / SLIDEOVER VIEW
  // ==========================================
  if (activeTaskGid && taskDetail) {
    const shortId = `#${taskDetail.gid.slice(-6)}`
    const modifiedTimeMs = new Date(taskDetail.modified_at).getTime()
    const isCompleted = taskDetail.completed

    const kvItems = [
      { label: 'Status', value: isCompleted ? 'Completed' : 'Incomplete / Open' },
      { label: 'Assignee', value: taskDetail.assignee?.name || 'Unassigned' },
      { label: 'Due Date', value: taskDetail.due_on || 'None' },
      { label: 'Section', value: taskDetail.section || 'None' },
      { label: 'Tags', value: taskDetail.tags?.length ? taskDetail.tags.join(', ') : 'None' }
    ]

    return (
      <Stack gap="sm">
        {/* Navigation & Header */}
        <Box padding="xs" border="neutral" radius="sm">
          <Row justify="between" align="center">
            <Button
              size="xs"
              variant="ghost"
              onPress={() => {
                set(activeTaskGidAtom, null)
                set(taskDetailAtom, null)
                set(actionFeedbackAtom, null)
              }}
            >
              ← Back to issues
            </Button>
            <Badge tone={isCompleted ? 'neutral' : 'positive'}>
              {isCompleted ? 'Closed' : 'Open'}
            </Badge>
          </Row>
        </Box>

        {feedback ? <Callout tone="success" title={feedback} /> : null}

        {/* Task Title & Meta Header */}
        <Box padding="sm" border="neutral" radius="sm">
          <Stack gap="xs">
            <Row justify="between" align="center">
              <Text size="xs" muted>
                Asana {shortId}
              </Text>
              {!isNaN(modifiedTimeMs) ? (
                <Row gap="xs" align="center">
                  <Text size="xs" muted>
                    Updated:
                  </Text>
                  <RelativeTime at={modifiedTimeMs} format="short" muted />
                </Row>
              ) : null}
            </Row>
            <Heading level={3}>{taskDetail.name}</Heading>
          </Stack>
        </Box>

        {/* Actions Bar */}
        <Box padding="xs" border="neutral" radius="sm">
          <Row justify="between" align="center">
            <Button
              size="xs"
              variant={isCompleted ? 'outline' : 'solid'}
              tone={isCompleted ? 'neutral' : 'success'}
              onPress={() => void toggleTaskStatus(taskDetail)}
            >
              {isCompleted ? 'Reopen Issue' : '✓ Mark as Complete'}
            </Button>

            <Button
              size="xs"
              variant="ghost"
              onPress={() => {
                if (taskDetail.permalink_url) {
                  void plugin.request('asana.openExternal', { url: taskDetail.permalink_url })
                }
              }}
            >
              Open in Asana ↗
            </Button>
          </Row>
        </Box>

        {/* Key-Value Details */}
        <Box padding="sm" border="neutral" radius="sm">
          <KeyValue label="Issue Attributes" items={kvItems} />
        </Box>

        {/* Description / Notes Body */}
        <Box padding="sm" border="neutral" radius="sm">
          <Stack gap="xs">
            <Text weight="medium" size="xs">
              Description / Notes
            </Text>
            {loadingDetail ? (
              <Row align="center" gap="xs">
                <Spinner label="Loading notes..." />
                <Text size="xs" muted>
                  Fetching details from Asana…
                </Text>
              </Row>
            ) : taskDetail.notes && taskDetail.notes.trim().length > 0 ? (
              <Markdown content={taskDetail.notes} />
            ) : (
              <Text size="xs" muted>
                (No description provided for this task)
              </Text>
            )}
          </Stack>
        </Box>

        {/* Activity & Comments Section */}
        <Box padding="sm" border="neutral" radius="sm">
          <Stack gap="sm">
            <Row justify="between" align="center">
              <Text weight="medium" size="xs">
                Activity & Comments
              </Text>
              {taskDetail.comments?.length ? (
                <Text size="xs" muted>
                  {taskDetail.comments.length} item(s)
                </Text>
              ) : null}
            </Row>

            {/* Comment Form */}
            <Stack gap="xs">
              <Textarea
                label="Add a comment"
                labelHidden
                placeholder="Tulis komentar atau update progres..."
                value={newCommentText}
                rows={2}
                onChange={(val) => set(newCommentTextAtom, val)}
              />
              <Row justify="end">
                <Button
                  size="xs"
                  variant="solid"
                  tone="accent"
                  disabled={sendingComment || !newCommentText.trim()}
                  onPress={() => void sendComment(taskDetail.gid)}
                >
                  {sendingComment ? 'Sending…' : 'Post Comment'}
                </Button>
              </Row>
            </Stack>

            {/* Comments List */}
            {taskDetail.comments && taskDetail.comments.length > 0 ? (
              <Stack gap="xs">
                {taskDetail.comments.map((c) => {
                  const isUserComment = c.type === 'comment'
                  const createdMs = new Date(c.created_at).getTime()
                  return (
                    <Box
                      key={c.gid}
                      padding="xs"
                      border="neutral"
                      radius="sm"
                      background={isUserComment ? 'none' : 'muted'}
                    >
                      <Stack gap="xs">
                        <Row justify="between" align="center">
                          <Text size="xs" weight={isUserComment ? 'medium' : 'normal'} muted={!isUserComment}>
                            {c.created_by?.name || (isUserComment ? 'User' : 'Asana System')}
                          </Text>
                          {!isNaN(createdMs) ? (
                            <RelativeTime at={createdMs} format="short" muted />
                          ) : null}
                        </Row>
                        {isUserComment ? (
                          <Markdown content={c.text} />
                        ) : (
                          <Text size="xs" muted>
                            {c.text}
                          </Text>
                        )}
                      </Stack>
                    </Box>
                  )
                })}
              </Stack>
            ) : !loadingDetail ? (
              <Text size="xs" muted>
                Belum ada komentar di issue ini.
              </Text>
            ) : null}
          </Stack>
        </Box>
      </Stack>
    )
  }

  // ==========================================
  // LIST VIEW
  // ==========================================
  const openCount = tasks.filter((t) => !t.completed).length
  const closedCount = tasks.filter((t) => t.completed).length

  const projectOptions = projects.map((p) => ({
    value: p.gid,
    label: p.name
  }))

  const selectedProjectName = projects.find((p) => p.gid === selectedProj)?.name ?? ''

  const filteredTasks = tasks.filter((t) => {
    if (statusFilter === 'open' && t.completed) return false
    if (statusFilter === 'closed' && !t.completed) return false

    if (!searchQuery) return true
    return (
      t.name.toLowerCase().includes(searchQuery) ||
      t.gid.includes(searchQuery) ||
      (t.assignee?.name && t.assignee.name.toLowerCase().includes(searchQuery))
    )
  })

  return (
    <Stack gap="xs">
      {/* Top Header / View Switcher (Matches Orca Issues Provider & Filter Tabs) */}
      <Box padding="xs" border="neutral" radius="sm">
        <Row justify="between" align="center">
          <Row gap="xs" align="center">
            <Button
              size="xs"
              variant={statusFilter === 'open' ? 'solid' : 'ghost'}
              onPress={() => set(statusFilterAtom, 'open')}
            >
              Open ({openCount})
            </Button>
            <Button
              size="xs"
              variant={statusFilter === 'closed' ? 'solid' : 'ghost'}
              onPress={() => set(statusFilterAtom, 'closed')}
            >
              Closed ({closedCount})
            </Button>
            <Button
              size="xs"
              variant={statusFilter === 'all' ? 'solid' : 'ghost'}
              onPress={() => set(statusFilterAtom, 'all')}
            >
              All ({tasks.length})
            </Button>
          </Row>
          <Button
            size="xs"
            variant="ghost"
            onPress={() => {
              if (selectedProj) void fetchTasks(selectedProj)
            }}
          >
            Refresh
          </Button>
        </Row>
      </Box>

      {/* Project Selector & Search Query */}
      <Stack gap="xs">
        <Select
          label="Project"
          labelHidden
          value={selectedProj}
          options={projectOptions}
          placeholder="Select Asana Project..."
          onChange={(gid) => {
            set(selectedProjectAtom, gid)
            void fetchTasks(gid)
          }}
        />

        <Input
          type="search"
          label="Filter issues"
          labelHidden
          placeholder="is:open filter issues..."
          value={searchQuery}
          onChange={(q) => set(searchQueryAtom, q)}
        />
      </Stack>

      {/* Issue Items List */}
      {loading ? (
        <Box padding="sm" align="center">
          <Row justify="center" gap="xs" align="center">
            <Spinner label="Loading issues..." />
            <Text muted size="xs">
              Loading issues…
            </Text>
          </Row>
        </Box>
      ) : filteredTasks.length === 0 ? (
        <Box padding="sm" align="center">
          <EmptyState title="No issues found">
            <Text muted size="xs">
              Tidak ada issue di view atau kata kunci ini.
            </Text>
          </EmptyState>
        </Box>
      ) : (
        <Stack gap="xs">
          {filteredTasks.map((t) => {
            const shortId = `#${t.gid.slice(-6)}`
            const modifiedTimeMs = new Date(t.modified_at).getTime()

            return (
              <Box
                key={t.gid}
                padding="xs"
                border="neutral"
                radius="sm"
              >
                <Stack gap="xs">
                  {/* Top Metadata Line: Provider / Tag, Short ID, Status Badge, Relative Time */}
                  <Row justify="between" align="center">
                    <Row gap="xs" align="center">
                      {selectedProjectName ? (
                        <Text size="xs" muted>
                          {selectedProjectName}
                        </Text>
                      ) : null}
                      <Text size="xs" muted>
                        {shortId}
                      </Text>
                      <Badge tone={t.completed ? 'neutral' : 'positive'}>
                        {t.completed ? 'Closed' : 'Open'}
                      </Badge>
                    </Row>
                    {!isNaN(modifiedTimeMs) ? (
                      <RelativeTime at={modifiedTimeMs} format="short" muted />
                    ) : null}
                  </Row>

                  {/* Title */}
                  <Text weight="medium" size="xs">
                    {t.name}
                  </Text>

                  {/* Bottom Footer: Assignee & View Details */}
                  <Row justify="between" align="center">
                    <Row gap="xs" align="center">
                      <Text size="xs" muted>
                        Assignee:
                      </Text>
                      <Text size="xs">
                        {t.assignee?.name || 'Unassigned'}
                      </Text>
                    </Row>

                    <Button
                      size="xs"
                      variant="ghost"
                      onPress={() => void openTaskDetail(t)}
                    >
                      Detail →
                    </Button>
                  </Row>
                </Stack>
              </Box>
            )
          })}
        </Stack>
      )}
    </Stack>
  )
}
