import {DemoLink} from "../../trust/app/CameraStories"
export default function Presentation(){
return <main className="suite"><small>PUBLIC BETA</small><h1>Kinseso Vision</h1>
<p>One account brings together evidence capture, community publishing and a marketplace.</p>
<DemoLink incident/>
<div className="cards">{[["01 · Record","Capture short clips and check which uploads reached the vault.","/trust/app/live"],["02 · Create","Design original media and share posts with the community.","/trust/creators?view=design"],["03 · Shop","Explore sample products and review simulated orders. No money moves.","/marketplace"]].map(([name,body,url])=><article key={name}><h2>{name}</h2><p>{body}</p><a href={url}>Explore {name.slice(5)}</a></article>)}</div>
 <a href="/blog">Watch the guides</a></main>
}
