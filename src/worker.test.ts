// `orca plugin test .` runs this in Node with the same runtime and checks Orca uses.
import { assert, mountWorker, test } from 'orca/testing'
import * as workerModule from './worker'

test('worker activates and registers handlers', async () => {
  const worker = await mountWorker(workerModule)
  assert.ok(worker)
})
