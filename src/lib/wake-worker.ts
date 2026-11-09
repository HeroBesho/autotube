// Optional. When GITHUB_DISPATCH_TOKEN and GITHUB_REPO are set, queuing a video starts the GitHub worker right away
// instead of waiting for the next hourly run. Without them nothing happens and the hourly schedule still works.
export async function wakeWorker(): Promise<boolean> {
  const token = process.env.GITHUB_DISPATCH_TOKEN?.trim();
  const repo = process.env.GITHUB_REPO?.trim(); // for example HeroBesho/autotube
  if (!token || !repo || !/^[\w.-]+\/[\w.-]+$/.test(repo)) return false;
  try {
    const res = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/worker.yml/dispatches`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ref: process.env.GITHUB_BRANCH?.trim() || "main" }),
      signal: AbortSignal.timeout(8000),
    });
    return res.ok;
  } catch {
    /* the hourly schedule still picks the video up */
    return false;
  }
}
