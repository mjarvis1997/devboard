// One joined checkout as the server sees it: its config, folders and hosts, passed to server code in place of config.ts's singletons. See docs/server.md.
import { homedir } from 'node:os'
import { basename } from 'node:path'
import { CONFIG_FILE, NoConfigError, originUrl, readConfig, repoKey, stateDir, userConfigFile, type Config } from './config'
import { hostsFor, type CodeHost, type IssueTracker } from './hosts'
import { plansDir } from './plans'
import { refinedDir } from './refined'

export interface Repo {
  // <owner>/<repo>, else local/<name>: the board's URL prefix.
  key: string
  name: string
  root: string
  config: Config
  stateDir: string
  plansDir: string
  refinedDir: string
  hosts: { issues: IssueTracker; code: CodeHost }
}

type Env = Record<string, string | undefined>

// Throws ConfigError for a checkout that never ran devboard init or whose config is invalid.
export function openRepo(root: string, env: Env = process.env, home: string = homedir(), origin: (root: string) => string | null = originUrl): Repo {
  const { config, source } = readConfig(root, env, home, origin)
  if (!source) throw new NoConfigError(`no ${CONFIG_FILE} in ${root} or ${userConfigFile(root, env, home, origin)}; run devboard init (docs/configuration.md)`)
  return {
    key: repoKey(origin(root), root),
    name: basename(root),
    root,
    config,
    stateDir: stateDir(root, env, home, origin),
    plansDir: plansDir(root, env, home, origin),
    refinedDir: refinedDir(root, env, home, origin),
    hosts: hostsFor(config, root),
  }
}
