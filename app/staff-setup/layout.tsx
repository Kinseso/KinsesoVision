// Static HTML cannot carry the per-request script nonce.
export const dynamic = "force-dynamic"

export default function StaffSetupLayout({children}:{children: React.ReactNode}) {
  return children
}
