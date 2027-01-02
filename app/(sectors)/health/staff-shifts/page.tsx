import StaffShifts from "@/app/health-care/StaffShifts"
export const dynamic="force-dynamic"
export const metadata={title:"Private staff shift ledger",robots:{index:false,follow:false}}
export default function Page(){return <main className="suite"><a href="/health">Back to Care Hub</a><h1>Staff shift ledger</h1><StaffShifts/></main>}
