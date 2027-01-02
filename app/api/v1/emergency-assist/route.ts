import {disabledEmergencyDispatch} from "@/trust/lib/emergency-assist"
export const dynamic="force-dynamic"
// No env toggle, data, session, external transport, queue or recipient processing.
export const GET=()=>disabledEmergencyDispatch("GET")
export const POST=()=>disabledEmergencyDispatch("POST")
export const PATCH=()=>disabledEmergencyDispatch("PATCH")
export const DELETE=()=>disabledEmergencyDispatch("DELETE")
