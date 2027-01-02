// Fictional, closed-choice examples only; no organisation or worker identities.
export const providerTypes = ["Residential care home","Domiciliary care company","Staffing agency"] as const
export const exampleRegions = ["England example","Scotland example","Wales example","Northern Ireland example"] as const
export const registrationExamples = ["Registration not assessed","Regulated activity may require registration","Staff supply only; scope requires review"] as const
export const staffingRoles = ["Care assistant","Senior care assistant","Support worker","Registered nurse"] as const
export const shiftLengths = [4,6,8,12] as const
export const shiftDays = ["Sample day 1","Sample day 2","Sample day 3","Sample day 4","Sample day 5","Sample day 6","Sample day 7"] as const
export const shiftWindows = ["Day","Evening","Night"] as const
export const requirementOptions = ["Relevant role experience","Identity and right-to-work check","References and appropriate safeguarding checks","Role-specific training and competence","Professional registration where applicable","Site induction and supervision"] as const
type Choice<T extends readonly unknown[]> = T[number]
export type ProviderDraft = {type: Choice<typeof providerTypes>; region: Choice<typeof exampleRegions>; registration: Choice<typeof registrationExamples>}
export type StaffingDraft = {site: "Residential care home"|"Domiciliary care company"; role: Choice<typeof staffingRoles>;staff: number; hours: Choice<typeof shiftLengths>; days: Choice<typeof shiftDays>[]; window: Choice<typeof shiftWindows>; requirements: Choice<typeof requirementOptions>[]}
const exactKeys = (v:unknown, keys:readonly string[]):v is Record<string,unknown> =>
 !!v && typeof v==="object" && !Array.isArray(v) && Object.keys(v).length===keys.length && keys.every(k=>Object.hasOwn(v,k))
const member = (values: readonly unknown[], v:unknown)=>values.includes(v)
const selections = (values:readonly unknown[], v:unknown)=>Array.isArray(v)&&v.length>0&&v.length<=values.length&&new Set(v).size===v.length&&v.every(x=>values.includes(x))
export function validProvider(v:unknown):v is ProviderDraft{
 return exactKeys(v,["type","region","registration"]) && member(providerTypes,v.type) && member(exampleRegions,v.region) && member(registrationExamples,v.registration)
}
export function validStaffing(v:unknown):v is StaffingDraft {
 return exactKeys(v,["site","role","staff","hours","days","window","requirements"]) &&
 member(providerTypes.slice(0,2),v.site)&&member(staffingRoles,v.role)&&typeof v.staff==="number"&&Number.isInteger(v.staff)&&v.staff>=1&&v.staff<=10&&member(shiftLengths,v.hours)&&member(shiftWindows,v.window)&&selections(shiftDays,v.days)&&selections(requirementOptions,v.requirements)
}
export function staffingSummary(v:unknown) {
 if(!validStaffing(v))return null
 return {shiftCount:v.days.length,staffHours:v.staff*v.hours*v.days.length}
}
// Never enable a live submit through a client-supplied flag or environment switch.
export function staffingBoundary(method:string) {
 return Response.json({enabled:false,mode:"example-only"},{status:method==="GET"?200:403,headers:{"Cache-Control":"private, no-store"}})
}
