// Public ownership proof for IndexNow; not an account credential.
// The existing app middleware still enforces its environment guard.
export const dynamic = "force-static"

export function GET() {
  return new Response("cc0d5aab5d9fa1ee8c530dd855be6ae8", {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "X-Robots-Tag": "noindex, nofollow, noarchive",
    },
  })
}
