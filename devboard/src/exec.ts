export async function run(cmd: string[], cwd: string, env?: Record<string, string>): Promise<{ code: number; stdout: string; stderr: string }> {
  const proc = Bun.spawn(cmd, { cwd, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe', env: env && { ...process.env, ...env } })
  const [stdout, stderr, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ])
  return { code, stdout, stderr }
}

// Like run, but throws with the command's stderr on a non-zero exit.
export async function runOk(cmd: string[], cwd: string, env?: Record<string, string>): Promise<string> {
  const { code, stdout, stderr } = await run(cmd, cwd, env)
  if (code !== 0) throw new Error(`${cmd.slice(0, 3).join(' ')}: ${stderr.trim() || `exit ${code}`}`)
  return stdout
}
