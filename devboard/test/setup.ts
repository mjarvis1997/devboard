// Tests run without a devboard.json: give every module the same fixed config and repo root.
import { parseConfig, setConfig } from '../src/config'

export const TEST_ROOT = '/repo'

// A session devboard launched sets DEVBOARD_* (the port, the profile); they must not reach the code under test.
for (const k of Object.keys(process.env)) if (k.startsWith('DEVBOARD_')) delete process.env[k]

setConfig(
  parseConfig({
    issues: { kind: 'github', project: 'test-project' },
    code: { kind: 'github' },
    sessionPrefix: 'af',
    stations: {
      testDb: { lockDir: '/nonexistent' },
      servers: { lockDir: '/nonexistent', down: 'true' },
    },
  }),
  TEST_ROOT,
)
