// `orca plugin test .` runs this in Node with the same runtime and checks Orca uses.
import { assert, mockHost, mount, test } from 'orca/testing'
import * as panel from './panel'

const mockTask = {
  gid: '1234567890123456',
  name: 'Contoh Task Asana',
  completed: false,
  due_on: '2027-01-15',
  assignee: { name: 'Riza' },
  modified_at: new Date().toISOString(),
  permalink_url: 'https://app.asana.com/0/0/1234567890123456',
  notes: 'Ini adalah catatan deskripsi task Asana.',
  section: 'In Progress',
  tags: ['aimi-barcode']
}

test('renders asana panel and loads projects', async () => {
  const host = mockHost({
    requests: {
      'asana.getProjects': () => ({
        projects: [{ gid: 'proj_1', name: 'ORCA' }],
        activeProject: 'proj_1'
      }),
      'asana.getTasks': () => ({
        tasks: [mockTask]
      }),
      'asana.getTaskDetail': () => ({
        task: mockTask
      }),
      'asana.toggleComplete': ({ completed }) => ({
        ok: true,
        completed
      }),
      'asana.openExternal': () => ({ ok: true })
    }
  })

  const view = await mount(panel, { host })
  assert.ok(view)
  assert.deepEqual(view.errors, [])
  await view.unmount()
})
