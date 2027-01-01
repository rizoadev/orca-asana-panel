// The panel <-> worker contract for Asana Tasks.
export type AsanaProject = {
  gid: string
  name: string
  color?: string
}

export type AsanaComment = {
  gid: string
  created_at: string
  created_by: { name: string } | null
  text: string
  type: 'comment' | 'system'
}

export type AsanaTask = {
  gid: string
  name: string
  completed: boolean
  due_on: string | null
  assignee: { name: string } | null
  modified_at: string
  created_at?: string
  permalink_url: string
  notes?: string
  section?: string
  tags?: string[]
  comments?: AsanaComment[]
}

declare module 'orca' {
  interface PluginRequests {
    'asana.getProjects': {
      output: { projects: AsanaProject[]; activeProject: string | null }
    }
    'asana.getTasks': {
      input: { projectGid: string }
      output: { tasks: AsanaTask[] }
    }
    'asana.getTaskDetail': {
      input: { taskGid: string }
      output: { task: AsanaTask | null }
    }
    'asana.addComment': {
      input: { taskGid: string; text: string }
      output: { ok: boolean; comment?: AsanaComment }
    }
    'asana.toggleComplete': {
      input: { taskGid: string; completed: boolean }
      output: { ok: boolean; completed: boolean }
    }
    'asana.openExternal': {
      input: { url: string }
      output: { ok: boolean }
    }
  }
}

