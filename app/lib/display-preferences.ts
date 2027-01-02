// Display-only preferences. Never use these to determine access, residency, prices or eligibility.
export const languages={en:"English",nl:"Nederlands",sv:"Svenska",fr:"Français",es:"Español"} as const
export const regions=["","GB","NG","NL","SE","CA","AU","US"] as const
export const currencies=["GBP","NGN","EUR","SEK","CAD","AUD","USD"] as const
export type Language=keyof typeof languages
export type Region=typeof regions[number]
export type Currency=typeof currencies[number]
export type Preferences={language:Language;region:Region;currency:Currency}
export const defaults:Preferences={language:"en",region:"",currency:"GBP"}
export const storageKey="kv.display-preferences.v1"
export function sanitize(value:unknown):Preferences{
 const v=value&&typeof value==="object"?value as Partial<Preferences>:{}
 return {
  language:typeof v.language==="string"&&Object.hasOwn(languages,v.language)?v.language:defaults.language,
  region:regions.includes(v.region as Region)?v.region as Region:defaults.region,
  currency:currencies.includes(v.currency as Currency)?v.currency as Currency:defaults.currency
 }
}
export function displayLocale(p:Preferences){return p.region?p.language+"-"+p.region:p.language}
export function formatExample(p:Preferences){
 const safe=sanitize(p), {currency}=safe
 const date=new Date("2027-01-02T12:00:00Z")
 const sameLanguage=(locale:string,lang:Language)=>locale.toLowerCase().split("-")[0]===lang
 const format=(locale:string,lang:Language)=>{
  const num=new Intl.NumberFormat(locale,{style:"currency",currency,currencyDisplay:"code"})
  const time=new Intl.DateTimeFormat(locale,{dateStyle:"medium",timeZone:"UTC"})
  if(!sameLanguage(num.resolvedOptions().locale,lang)||!sameLanguage(time.resolvedOptions().locale,lang))throw Error("Locale unavailable")
  return {number:num.format(1234.56),date:time.format(date),lang}
 }
 try{return format(displayLocale(safe),safe.language)}
 catch{try{return format("en-GB","en")}catch{return {number:currency+" 1,234.56",date:"2027-01-02 (UTC)",lang:"en" as const}}}
}
const labels:Record<string,readonly [string,string,string,string]>={
 "/trust/app/dashboard": [
  "Dashboard",
  "Översikt",
  "Tableau de bord",
  "Panel"
 ],
 "/trust/demo": [
  "TrustCloud-video’s",
  "TrustCloud-videor",
  "Vidéos TrustCloud",
  "Vídeos de TrustCloud"
 ],
 "/trust/app/devices": [
  "Apparaten",
  "Enheter",
  "Appareils",
  "Dispositivos"
 ],
 "/trust/app/live": [
  "SecureStream • opname en rit-GPS",
  "SecureStream • inspelning och rese-GPS",
  "SecureStream • enregistrement et GPS du trajet",
  "SecureStream • grabación y GPS del trayecto"
 ],
 "/trust/app/evidence": [
  "Cloud en bewijskluis",
  "Moln och bevisvalv",
  "Cloud et coffre de preuves",
  "Nube y bóveda de pruebas"
 ],
 "/trust/app/incidents": [
  "KSEE • incidenten",
  "KSEE • incidenter",
  "KSEE • incidents",
  "KSEE • incidentes"
 ],
 "/trust/app/arrival-id": [
  "ArrivalID",
  "ArrivalID",
  "ArrivalID",
  "ArrivalID"
 ],
 "/arrival-partners": [
  "ArrivalID • partnervoorbeeld",
  "ArrivalID • partnerförhandsvisning",
  "ArrivalID • aperçu partenaire",
  "ArrivalID • vista previa de socios"
 ],
 "/trust/app/gateway": [
  "Gateway",
  "Gateway",
  "Gateway",
  "Gateway"
 ],
 "/trust/app/settings": [
  "Instellingen en meldingen",
  "Inställningar och aviseringar",
  "Paramètres et alertes",
  "Ajustes y alertas"
 ],
 "/trust/creators": [
  "Social Hub",
  "Social Hub",
  "Social Hub",
  "Social Hub"
 ],
 "/studio/local": [
  "AI-creatieve pilot",
  "AI-kreativ pilot",
  "Pilote créatif IA",
  "Piloto creativo con IA"
 ],
 "/trust/creators?view=friends": [
  "Vrienden en berichten",
  "Vänner och meddelanden",
  "Amis et messages",
  "Amigos y mensajes"
 ],
 "/trust/creators?view=design": [
  "Ontwerpstudio voor makers",
  "Designstudio för kreatörer",
  "Studio de création",
  "Estudio de diseño para creadores"
 ],
 "/trust/creators?view=live": [
  "Oproepen en uitzendingen",
  "Samtal och sändningar",
  "Appels et diffusions",
  "Llamadas y emisiones"
 ],
 "/profile": [
  "Mijn profiel",
  "Min profil",
  "Mon profil",
  "Mi perfil"
 ],
 "/trust/creators?view=saved": [
  "Opgeslagen berichten",
  "Sparade inlägg",
  "Publications enregistrées",
  "Publicaciones guardadas"
 ],
 "/blog": [
  "Blog en videogidsen",
  "Blogg och videoguider",
  "Blog et guides vidéo",
  "Blog y guías de vídeo"
 ],
 "/dating": [
  "Kinseso Dating",
  "Kinseso Dating",
  "Kinseso Dating",
  "Kinseso Dating"
 ],
 "/match": [
  "Ontdek profielen",
  "Upptäck profiler",
  "Découvrir les profils",
  "Descubrir perfiles"
 ],
 "/crypto": [
  "Cryptoterminal",
  "Kryptoterminal",
  "Terminal crypto",
  "Terminal de cripto"
 ],
 "/kinseso-token": [
  "Kinseso Token • concept",
  "Kinseso Token • koncept",
  "Kinseso Token • concept",
  "Kinseso Token • concepto"
 ],
 "/payments": [
  "Betalingen en facturering",
  "Betalningar och fakturering",
  "Paiements et facturation",
  "Pagos y facturación"
 ],
 "/trust/creators?view=earnings": [
  "Mijn inkomsten",
  "Mina intäkter",
  "Mes gains",
  "Mis ingresos"
 ],
 "/trust/creators?view=advertise": [
  "Adverteren",
  "Annonsera",
  "Publicité",
  "Publicidad"
 ],
 "/orders": [
  "Bestellingen",
  "Beställningar",
  "Commandes",
  "Pedidos"
 ],
 "/trust/pricing": [
  "Limieten gratis pilot",
  "Gränser för gratis pilot",
  "Limites du pilote gratuit",
  "Límites del piloto gratuito"
 ],
 "/pricing": [
  "Abonnementen",
  "Abonnemang",
  "Abonnements",
  "Planes de suscripción"
 ],
 "/health": [
  "Gezondheid • zorgverzoeken en dagboek",
  "Hälsa • vårdförfrågningar och dagbok",
  "Santé • demandes de soins et journal",
  "Salud • solicitudes de atención y diario"
 ],
 "/food": [
  "Eten",
  "Mat",
  "Alimentation",
  "Comida"
 ],
 "/beauty": [
  "Schoonheid",
  "Skönhet",
  "Beauté",
  "Belleza"
 ],
 "/salon": [
  "Salon",
  "Salong",
  "Salon",
  "Salón"
 ],
 "/fashion": [
  "Mode",
  "Mode",
  "Mode",
  "Moda"
 ],
 "/browser": [
  "Browser • zoeken op internet",
  "Webbläsare • webbsökning",
  "Navigateur • recherche Web",
  "Navegador • búsqueda web"
 ],
 "/map": [
  "Kaart • routeplanner",
  "Karta • ruttplanerare",
  "Carte • planificateur d’itinéraires",
  "Mapa • planificador de rutas"
 ],
 "/marketplace": [
  "Marktplaats",
  "Marknadsplats",
  "Place de marché",
  "Mercado"
 ],
 "/insurance": [
  "Verzekering • dekking vergelijken",
  "Försäkring • jämför skydd",
  "Assurance • comparer les garanties",
  "Seguros • comparar coberturas"
 ],
 "/logistics": [
  "Shopping Call • logistiek",
  "Shopping Call • logistik",
  "Shopping Call • logistique",
  "Shopping Call • logística"
 ],
 "/ai": [
  "AI • incidentbeoordeling",
  "AI • incidentgranskning",
  "IA • examen des incidents",
  "IA • revisión de incidentes"
 ],
 "/academy": [
  "Kinseso Academy",
  "Kinseso Academy",
  "Kinseso Academy",
  "Kinseso Academy"
 ],
 "/business-analysis": [
  "Bedrijfsanalyse",
  "Affärsanalys",
  "Analyse d’entreprise",
  "Análisis empresarial"
 ],
 "/analytics": [
  "Bedrijfsanalyses",
  "Verksamhetsanalys",
  "Analytique d’entreprise",
  "Analítica empresarial"
 ],
 "/stats": [
  "Statistieken • mijn activiteit",
  "Statistik • min aktivitet",
  "Statistiques • mon activité",
  "Estadísticas • mi actividad"
 ],
 "/report": [
  "Incidentrapporten",
  "Incidentrapporter",
  "Rapports d’incidents",
  "Informes de incidentes"
 ],
 "/trust/about": [
  "Over ons",
  "Om oss",
  "À propos",
  "Acerca de"
 ],
 "/trust/privacy": [
  "Privacy",
  "Integritet",
  "Confidentialité",
  "Privacidad"
 ],
 "/roadmap": [
  "Routekaart",
  "Färdplan",
  "Feuille de route",
  "Hoja de ruta"
 ],
 "/releases": [
  "Wat is nieuw",
  "Nyheter",
  "Nouveautés",
  "Novedades"
 ],
 "/deck": [
  "Presentatie",
  "Presentation",
  "Présentation",
  "Presentación"
 ],
 "/trust/contact": [
  "Contact",
  "Kontakt",
  "Contact",
  "Contacto"
 ],
 "/trust/faq": [
  "Veelgestelde vragen",
  "Vanliga frågor",
  "FAQ",
  "Preguntas frecuentes"
 ],
 "/trust/terms": [
  "Voorwaarden",
  "Villkor",
  "Conditions",
  "Condiciones"
 ],
 "/trust/cookies": [
  "Cookies",
  "Kakor",
  "Cookies",
  "Cookies"
 ],
 "/trust/securestream": [
  "SecureStream-overzicht",
  "SecureStream-översikt",
  "Présentation de SecureStream",
  "Descripción de SecureStream"
 ],
 "/trust/ksee": [
  "KSEE-overzicht",
  "KSEE-översikt",
  "Présentation de KSEE",
  "Descripción de KSEE"
 ],
 "/trust/evidence-vault": [
  "Overzicht bewijskluis",
  "Översikt över bevisvalvet",
  "Présentation du coffre",
  "Descripción de la bóveda"
 ]
}
const groups:Record<string,readonly [string,string,string,string]>={
 "TrustCloud":["TrustCloud","TrustCloud","TrustCloud","TrustCloud"],
 "Social & creators":["Sociaal en makers","Socialt och kreatörer","Social et créateurs","Social y creadores"],
 "Money & campaigns":["Geld en campagnes","Pengar och kampanjer","Argent et campagnes","Dinero y campañas"],
 "Explore":["Ontdekken","Utforska","Explorer","Explorar"],
 "Business & AI":["Zakelijk en AI","Företag och AI","Entreprise et IA","Empresas e IA"],
 "About Kinseso":["Over Kinseso","Om Kinseso","À propos de Kinseso","Acerca de Kinseso"],
 "All apps":["Alle apps","Alla appar","Toutes les applications","Todas las aplicaciones"],
 "Marketplace":["Marktplaats","Marknadsplats","Place de marché","Mercado"],
 "Social Hub":["Social Hub","Social Hub","Social Hub","Social Hub"],
 "Browser":["Browser","Webbläsare","Navigateur","Navegador"],
 "Payments":["Betalingen","Betalningar","Paiements","Pagos"],
 "Crypto":["Crypto","Krypto","Crypto","Cripto"]
}
export function localized(lang:Language,english:string,path?:string):{text:string;lang:Language}{
 const index=(["nl","sv","fr","es"] as const).findIndex(l=>l===lang)
 const key=path||english, catalog=path?labels:groups
 const value=index<0||!Object.hasOwn(catalog,key)?undefined:catalog[key]?.[index]
 return value?.trim()?{text:value,lang}:{text:english,lang:"en"}
}
export function translated(lang:Language,english:string,path?:string){return localized(lang,english,path).text}
const englishRegions:Record<Region,string>={"":"Not selected / Other",GB:"United Kingdom",NG:"Nigeria",NL:"Netherlands",SE:"Sweden",CA:"Canada",AU:"Australia",US:"United States"}
export function countryDisplay(region:Region,lang:Language):{text:string;lang:Language}{
 if(region){
  try{const names=new Intl.DisplayNames([lang],{type:"region",fallback:"none"}),text=names.of(region)
   if(text&&text!==region&&names.resolvedOptions().locale.toLowerCase().split("-")[0]===lang)return {text,lang}
  }catch{/* Older browser or unsupported locale. */}
 }
 return {text:englishRegions[region],lang:"en"}
}
export function countryLabel(region:Region,lang:Language){return countryDisplay(region,lang).text}
