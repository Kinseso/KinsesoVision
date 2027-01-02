import {staffingBoundary} from "@/app/health-care/staffing-draft"
export const dynamic="force-dynamic"
// Deliberately disabled: do not read payload, session, contacts, or database.
// Production requires separately reviewed organisation enrolment and policy gates.
export const GET=()=>staffingBoundary("GET")
export const POST=()=>staffingBoundary("POST")
export const PATCH=()=>staffingBoundary("PATCH")
export const DELETE=()=>staffingBoundary("DELETE")
