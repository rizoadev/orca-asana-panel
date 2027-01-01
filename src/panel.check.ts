// `orca plugin check` renders the panel once per scenario, each with the worker on a fresh
// host. Seed what the worker reads so check shows more than the first state.
import { defineCheck } from 'orca/testing'

const sampleTask = {
  gid: '1221920060457122',
  name: '[aimi-barcode][P2] Pisahkan tanggung jawab route dan service app_barcode',
  completed: true,
  due_on: null,
  assignee: null,
  modified_at: '2027-01-01T03:15:03.396Z',
  created_at: '2026-12-30T05:25:11.084Z',
  permalink_url: 'https://app.asana.com/1/1190658618548156/project/1221919842007446/task/1221920060457122',
  notes: 'Tindak lanjut audit Aimi Barcode pada main @ 8b513a74.\n\nKonteks\nbarcode_service.py berisi 2.331 baris...',
  section: 'Complete',
  tags: ['aimi-barcode']
}

export default defineCheck({
  fresh: {
    requests: {
      'asana.getProjects': () => ({
        projects: [{ gid: '1221919842007446', name: 'ORCA' }],
        activeProject: '1221919842007446'
      }),
      'asana.getTasks': () => ({
        tasks: [sampleTask]
      })
    }
  },
  detail: {
    requests: {
      'asana.getProjects': () => ({
        projects: [{ gid: '1221919842007446', name: 'ORCA' }],
        activeProject: '1221919842007446'
      }),
      'asana.getTasks': () => ({
        tasks: [sampleTask]
      }),
      'asana.getTaskDetail': () => ({
        task: sampleTask
      })
    }
  }
})
