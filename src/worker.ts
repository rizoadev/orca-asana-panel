import type { OrcaWorkerApi } from 'orca/worker'
import type { AsanaComment, AsanaProject, AsanaTask } from './protocol'

async function getHeaders(orca: OrcaWorkerApi): Promise<Record<string, string>> {
  const secretPat = (await orca.secrets.get('asana_pat')) || process.env.ASANA_PAT || ''
  if (!secretPat) {
    throw new Error('Asana Personal Access Token (PAT) not configured. Set secrets.asana_pat or ASANA_PAT env.')
  }
  return {
    Authorization: `Bearer ${secretPat}`,
    Accept: 'application/json'
  }
}

export default function activate(orca: OrcaWorkerApi): void {
  orca.panels.handle('asana.getProjects', async () => {
    try {
      const headers = await getHeaders(orca)
      const userRes = await fetch('https://app.asana.com/api/1.0/users/me', { headers })
      const userData = (await userRes.json()) as { data?: { workspaces?: { gid: string }[] } }
      const workspaces = userData.data?.workspaces ?? []
      if (workspaces.length === 0) {
        return { projects: [], activeProject: null }
      }

      const allProjects: AsanaProject[] = []
      for (const ws of workspaces) {
        const projRes = await fetch(
          `https://app.asana.com/api/1.0/workspaces/${ws.gid}/projects?opt_fields=name,color`,
          { headers }
        )
        const projData = (await projRes.json()) as { data?: AsanaProject[] }
        if (projData.data) {
          allProjects.push(...projData.data)
        }
      }

      const storedProj = await orca.storage.get('active_project')
      const activeProject =
        typeof storedProj === 'string' && allProjects.some((p) => p.gid === storedProj)
          ? storedProj
          : (allProjects[0]?.gid ?? null)

      return { projects: allProjects, activeProject }
    } catch (err) {
      orca.log(`[Asana Worker] getProjects error: ${String(err)}`)
      return { projects: [], activeProject: null }
    }
  })

  orca.panels.handle('asana.getTasks', async ({ projectGid }) => {
    try {
      const headers = await getHeaders(orca)
      await orca.storage.set('active_project', projectGid)
      const res = await fetch(
        `https://app.asana.com/api/1.0/projects/${projectGid}/tasks?opt_fields=name,completed,due_on,assignee.name,modified_at,permalink_url`,
        { headers }
      )
      const data = (await res.json()) as { data?: AsanaTask[] }
      return { tasks: data.data ?? [] }
    } catch (err) {
      orca.log(`[Asana Worker] getTasks error: ${String(err)}`)
      return { tasks: [] }
    }
  })

  orca.panels.handle('asana.getTaskDetail', async ({ taskGid }) => {
    try {
      const headers = await getHeaders(orca)
      const [taskRes, storiesRes] = await Promise.all([
        fetch(
          `https://app.asana.com/api/1.0/tasks/${taskGid}?opt_fields=name,completed,due_on,assignee.name,modified_at,created_at,permalink_url,notes,memberships.section.name,tags.name`,
          { headers }
        ),
        fetch(
          `https://app.asana.com/api/1.0/tasks/${taskGid}/stories?opt_fields=gid,created_at,created_by.name,text,type`,
          { headers }
        )
      ])

      const json = (await taskRes.json()) as {
        data?: {
          gid: string
          name: string
          completed: boolean
          due_on: string | null
          assignee: { name: string } | null
          modified_at: string
          created_at: string
          permalink_url: string
          notes: string
          memberships?: { section?: { name: string } }[]
          tags?: { name: string }[]
        }
      }
      if (!json.data) return { task: null }

      let comments: AsanaComment[] = []
      try {
        const storiesJson = (await storiesRes.json()) as {
          data?: {
            gid: string
            created_at: string
            created_by?: { name: string } | null
            text: string
            type: 'comment' | 'system'
          }[]
        }
        if (storiesJson.data) {
          comments = storiesJson.data.map((s) => ({
            gid: s.gid,
            created_at: s.created_at,
            created_by: s.created_by ?? null,
            text: s.text,
            type: s.type
          }))
        }
      } catch {
        // Abaikan jika stories gagal
      }

      const d = json.data
      const task: AsanaTask = {
        gid: d.gid,
        name: d.name,
        completed: d.completed,
        due_on: d.due_on,
        assignee: d.assignee,
        modified_at: d.modified_at,
        created_at: d.created_at,
        permalink_url: d.permalink_url,
        notes: d.notes,
        section: d.memberships?.[0]?.section?.name,
        tags: d.tags?.map((t) => t.name),
        comments
      }
      return { task }
    } catch (err) {
      orca.log(`[Asana Worker] getTaskDetail error: ${String(err)}`)
      return { task: null }
    }
  })

  orca.panels.handle('asana.addComment', async ({ taskGid, text }) => {
    try {
      const headers = await getHeaders(orca)
      const res = await fetch(`https://app.asana.com/api/1.0/tasks/${taskGid}/stories`, {
        method: 'POST',
        headers: {
          ...headers,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          data: { text }
        })
      })
      const json = (await res.json()) as {
        data?: {
          gid: string
          created_at: string
          created_by?: { name: string } | null
          text: string
          type: 'comment' | 'system'
        }
      }
      if (json.data) {
        return {
          ok: true,
          comment: {
            gid: json.data.gid,
            created_at: json.data.created_at,
            created_by: json.data.created_by ?? null,
            text: json.data.text,
            type: json.data.type
          }
        }
      }
      return { ok: false }
    } catch (err) {
      orca.log(`[Asana Worker] addComment error: ${String(err)}`)
      return { ok: false }
    }
  })

  orca.panels.handle('asana.toggleComplete', async ({ taskGid, completed }) => {
    try {
      const headers = await getHeaders(orca)
      const res = await fetch(`https://app.asana.com/api/1.0/tasks/${taskGid}`, {
        method: 'PUT',
        headers: {
          ...headers,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          data: { completed }
        })
      })
      const json = (await res.json()) as { data?: { completed: boolean } }
      return { ok: true, completed: json.data?.completed ?? completed }
    } catch (err) {
      orca.log(`[Asana Worker] toggleComplete error: ${String(err)}`)
      return { ok: false, completed: !completed }
    }
  })

  orca.panels.handle('asana.openExternal', async ({ url }) => {
    try {
      const { exec } = await import('child_process')
      exec(`open "${url.replace(/"/g, '\\"')}"`)
      return { ok: true }
    } catch {
      return { ok: false }
    }
  })
}
