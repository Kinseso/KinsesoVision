"use client";
import PilotInvite from "./PilotInvite";
import Calls from "./Calls";
import Creative from "./Creative";
import { useState, useEffect } from "react";
import {useEffectEvent} from "./event";
import {
  Heart,
  MessageCircle,
  Share2,
  Sparkles,
  Users,
  Store,
  AudioLines,
  Video,
  Camera,
  Megaphone,
  PenLine,
  Trash2,
  Flag,
  ExternalLink,
} from "lucide-react";
import { api } from "./site";
import { advise, recommend } from "../lib/copilot";
import { Activity, Studio, Placement, Support, type StudioData } from "./studio";
import "./community.css";
type Member = { name: string; bio: string; shop: string; id: string };
type Entry = {
  recognised: number;
  byline: string | null;
  receipt: string | null;
  shares: number;
  shared: number | null;
  onWall: number;
  price: number;
  premium: string | null;
  ads: number;
  monetised: number;
  id: string;
  creator: string;
  name: string;
  caption: string;
  link: string;
  topic: string;
  likes: number;
  liked: number;
  replies: number;
  shop: string;
  bio: string;
  created: number;
  following: number;
};
type Data = {
  wall: Member | null;
  directory: Member[];
  saved:string[];
  friends: {unread:number;id:string; name:string; sender:string; accepted:number}[];
  studio: StudioData;
  profile: Member | null;
  items: Entry[];
  stats: {
    published: number;
    followers: number;
    likes: number;
    visitors: number;
  };
};
const when = (n: number) =>
  new Date(n).toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  });
const base = "creators/posts/";
export default function Community() {
  const [data, set] = useState<Data>(),
    [message, say] = useState(""),
    [busy, lock] = useState(false),
    [editing, edit] = useState(false),
    [caption, write] = useState(""),
    [link, url] = useState(""),
    [platform, target] = useState("Community"),
    [tab, choose] = useState("Latest"),
    [query, search] = useState(""),
    [open, toggle] = useState(""),
    [comments, replies] = useState<
      {
        name: string;
        body: string;
        created: number;
        id: string;
        responding?: string;
        creator: string;
        helpful: number;
      }[]
    >([]),
    [sharing, share] = useState(""),
    [draft, suggest] = useState("");
  const [paid, gate] = useState(false),
    [ads, permit] = useState(false),
    [extra, bonus] = useState(""),
    [price, cost] = useState(2),
    [parent, respond] = useState<{ name: string; id: string } | null>(null);
  const [original, confirmOriginal] = useState(false);
  const [peer,chat]=useState("");
  const [people, findPeople] = useState("");
  const [expanded, expand] = useState(false);
  function openFinder(){
    expand(true);
    requestAnimationFrame(()=>{
      const target=document.getElementById("friend-search") ?? document.getElementById("social-name");
      target?.focus({preventScroll:true});
      target?.scrollIntoView({block:"center"});
    });
  }
  useEffect(() => {
    if (new URLSearchParams(location.search).get("view")==="friends") expand(true);
    const view=new URLSearchParams(location.search).get("view"); if(view==="profile") edit(true); if(view==="saved") choose("Saved");
  }, []);
  const friendButton = (peer:string, action:string, label:string) =>
    <button className="pill" type="button" disabled={busy} onClick={()=>{
      if(action==="remove" && !window.confirm("Remove this friend?")) return;
      void run(async()=>{ await api("creators/friends",{peer,action}); findPeople(""); },label+" · Done");
    }}>{label}</button>;
  const profile = data?.profile;
  const loaded = !!data;
  const profileId = profile?.id;
  const friendQuery = people.trim().toLowerCase();
  const matches = (member: {name:string}) => member.name.toLowerCase().includes(friendQuery);
  const connections = data?.friends?.filter(matches) ?? [];
  const known = new Set(data?.friends?.map(f=>f.id));
  const suggestions = data?.directory?.filter(m=>!known.has(m.id)&&matches(m)).slice(0,10) ?? [];
  useEffect(()=>{
    const mode=new URLSearchParams(location.search).get("view")
    if(!profileId||editing){
      if(mode!=="friends"||!loaded)return
      const frame=requestAnimationFrame(()=>document.getElementById("social-name")?.scrollIntoView({block:"center"}))
      return ()=>cancelAnimationFrame(frame)
    }
    if(mode==="saved"||mode==="friends"||mode==="design"){
      const frame=requestAnimationFrame(()=>document.getElementById("social-"+mode)?.scrollIntoView({block:"start"}))
      return ()=>cancelAnimationFrame(frame)
    }
  },[profileId,editing,loaded]);
  const info = advise(caption, platform);
  const load = async () => set(await api("creators" + location.search));
  const refresh = useEffectEvent(async () => {
    try {
      await load();
    } catch (e) {
      say((e as Error).message);
    }
  });
  useEffect(() => {
    void refresh();
    const id = setInterval(() => {
      if (!document.hidden) void refresh();
    }, 30000);
    return () => clearInterval(id);
  }, []);
  async function run(action: () => Promise<void>, notice = "") {
    lock(true);
    say("");
    try {
      await action();
      await load();
      say(notice);
    } catch (e) {
      say((e as Error).message);
    } finally {
      lock(false);
    }
  }
  const source =
    tab === "For you"
      ? recommend(data?.items || [], profile?.id || "")
      : data?.items || [];
  const feed = source.filter(
    (x) =>
      (tab === "For you" ||
        tab === "Latest" ||
        (tab === "Saved" ? data?.saved.includes(x.id) : tab === "Following" ? x.following : profile?.id === x.creator)) &&
      [x.name, x.caption, x.topic]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  return (
    <main className="community">
      <div className="wrap">
        <div className="chero">
          <div>
            <div className="eyebrow">KINSESO SOCIAL HUB</div>
            <h1>
              Share your work.
              <br />
              <em>Grow your audience.</em>
            </h1>
            <p>
              Meet other creators, publish your latest work and give supporters
              a way to buy from you.
            </p>
            {data&&!editing&&<button type="button" className="btn" onClick={openFinder}>Find friends</button>}{" "}
            <a className="btn" href="/matchmaking">Request matchmaking · 18+</a>
          </div>
          <div className="art" aria-hidden="true">
            <Megaphone size={116} />
            <span>
              <Camera />
            </span>
            <span>
              <AudioLines />
            </span>
            <span>
              <Video />
            </span>
            <span>
              <Heart />
            </span>
          </div>
        </div>
        <output className="notice">
          {message || (!data ? "Opening Social Hub…" : "")}
        </output>
        {message === "Sign in required" && (
          <a
            className="btn"
            href="/login"
            target="_top"
          >
            Sign in to join
          </a>
        )}
        {data && (!profile || editing) ? (
          <div className="columns">
            {!profile&&<Activity/>}
            <form
              className="panel"
              onSubmit={(e) => {
                e.preventDefault();
                const fields = Object.fromEntries(
                  new FormData(e.currentTarget),
                );
                void run(async () => {
                  await api("creators/profile", fields);
                  if(!profile)expand(true);
                  edit(false);
                }, "Creator profile saved");
              }}
            >
              <h3>
                <Users />{" "}
                {profile ? "Edit profile" : "Join as a member or creator"}
              </h3>
              <p>
                Create a profile to search for friends, send messages and receive calls. Only signed-in members of this site can view the community. Your
                camera library stays private.
              </p>
              <label>
                Member or creator name
                <input
                  id="social-name" name="name"
                  required
                  maxLength={42}
                  defaultValue={profile?.name}
                  placeholder="Your name or brand"
                />
              </label>
              <label>
                Short bio (optional)
                <textarea
                  name="bio"
                  maxLength={180}
                  defaultValue={profile?.bio}
                  placeholder="What do you create?"
                />
              </label>
              <label>
                Shop or support link (optional)
                <input
                  name="shop"
                  type="url"
                  defaultValue={profile?.shop}
                  placeholder="https://ko-fi.com/yourname"
                />
              </label>
              <small>
                Ko-fi, Buy Me a Coffee, Patreon, Gumroad, Etsy, Shopify or Stan.
                Payments happen on the linked service.
              </small>
              <div className="row">
                <button type="submit" disabled={busy}>
                  {profile ? "Save changes" : "Create my profile"}
                </button>
                {profile && (
                  <button type="button" onClick={() => edit(false)}>
                    Cancel
                  </button>
                )}
              </div>
            </form>
            <section className="panel">
              <h3>
                <Sparkles /> Creator Copilot
              </h3>
              <p>
                Use a local recommendation model to match your draft with a
                content category and suggest a caption, a creative direction and
                a relevant offer.
              </p>
              <h3>
                <Store /> Earn through your work
              </h3>
              <p>
                Add your storefront to every post. Track unique members who open
                it. A click does not confirm a sale.
              </p>
              <h3>
                <Share2 /> You choose what travels
              </h3>
              <p>
                The original creator keeps the credit. Enrolled members share
                75% of eligible test revenue through wall shares and helpful
                replies.
              </p>
            </section>
          </div>
        ) : profile && data ? (
          <>
            {" "}
            {!data.wall && <Calls friends={data.friends}/>}
            <section id="social-friends" className="connections">
              <button type="button" aria-expanded={expanded} onClick={()=>expand(!expanded)}>
                Find friends · Unread · {data.friends.reduce((sum,f)=>sum+(f.accepted?f.unread:0),0)} · Friends · {data.friends.filter(f=>f.accepted).length} · Requests received · {data.friends.filter(f=>!f.accepted && f.sender!==profile.id).length} {expanded?"▴":"▾"}
              </button>
              {expanded && <>
                <label>Search by name
                  <input id="friend-search" type="search" value={people} onChange={e=>findPeople(e.target.value)} placeholder="Search by name" />
                </label>
                <small>Search your friends, requests and the 100 newest members by Social Hub name.</small>
                {friendQuery&&!connections.length&&!suggestions.length&&<p role="status">No match. Check the name and ask your friend to create a Social Hub profile.</p>}
                {connections.map(f=><div className="row" key={f.id}>
                  <a href={"/trust/creators?wall="+f.id}>{f.name}</a>
                  {!!f.accepted && <button onClick={()=>chat(peer===f.id?"":f.id)}>{peer===f.id?"Close chat":"Message"} ({f.unread})</button>}
                  {f.accepted ? friendButton(f.id,"remove","Remove friend") :
                    f.sender===profile.id ? friendButton(f.id,"cancel","Cancel request") :
                    <>{friendButton(f.id,"accept","Accept")}{friendButton(f.id,"decline","Decline")}</>}
                </div>)}
                {data.friends.filter(f=>f.accepted && f.id===peer).map(f=><Thread key={f.id} peer={f.id} name={f.name}/>)}
                {suggestions.map(m=>
                  <div className="row" key={m.id}><a href={"/trust/creators?wall="+m.id}>{m.name}</a>{friendButton(m.id,"send","Add friend")}</div>)}
              </>}
            </section>
            <div className="wallnav">
              <a className={!data.wall ? "current" : ""} href="/trust/creators">
                Community feed
              </a>
              <a
                className={data.wall?.id === profile.id ? "current" : ""}
                href={"/trust/creators?wall=" + profile.id}
              >
                My wall
              </a>
              <label>
                Member walls
                <select
                  value={data.wall?.id || ""}
                  onChange={(e) =>
                    location.assign(
                      e.target.value
                        ? "/trust/creators?wall=" + e.target.value
                        : "/trust/creators",
                    )
                  }
                >
                  <option value="">Browse members</option>
                  <option value={profile.id}>My wall</option>
                  {data.directory.map((m) => (
                    <option value={m.id} key={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {!data.wall && <Creative draft={v=>{if(!caption||confirm("Replace the current draft?"))write(v)}}/>}
            {!data.wall && <Studio s={data.studio} busy={busy} run={run} />}
            <div className="columns">
              <div>
                {!data.wall && (
                  <form
                    className="panel"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void run(async () => {
                        await api("creators/posts", {
                          caption,
                          original,
                          link,
                          topic: info.topic,
                          price: paid ? Math.round(price * 100) : 0,
                          premium: paid ? extra : "",
                          ads,
                        });
                        write("");
                        confirmOriginal(false);
                        gate(false);
                        permit(false);
                        bonus("");
                        url("");
                        choose("Latest");
                        search("");
                      }, "Published to the member feed");
                    }}
                  >
                    <h3>
                      <PenLine /> New post
                    </h3>
                    <p>
                      Share text or link to a published photo, video or song.
                    </p>
                    <textarea
                      aria-label="Post caption"
                      maxLength={1800}
                      required
                      placeholder="What have you been working on?"
                      value={caption}
                      onChange={(e) => write(e.target.value)}
                    />
                    <input
                      aria-label="Public content link"
                      type="url"
                      value={link}
                      onChange={(e) => url(e.target.value)}
                      placeholder="Public content link (optional)"
                    />
                    <small>
                      YouTube, Instagram, TikTok, Facebook, LinkedIn, X,
                      Threads, Pinterest, Vimeo, Twitch, Spotify or SoundCloud.
                      Only post your own original work. To support another
                      creator, use Share to my wall.
                    </small>
                    <div className="row">
                      {data.studio.enrolled && (
                        <div className="perks">
                          <label>
                            <input
                              type="checkbox"
                              checked={ads}
                              onChange={(e) => permit(e.target.checked)}
                            />{" "}
                            Allow test sponsor ads
                          </label>
                          <label>
                            <input
                              type="checkbox"
                              checked={paid}
                              onChange={(e) => gate(e.target.checked)}
                            />{" "}
                            Add premium content
                          </label>
                          {paid && (
                            <>
                              <p>
                                The caption and public link remain visible. Only
                                the text below is locked. Test unlocks are free
                                of charge.
                              </p>
                              <label>
                                Premium text
                                <textarea
                                  required
                                  maxLength={6000}
                                  value={extra}
                                  onChange={(e) => bonus(e.target.value)}
                                />
                              </label>
                              <label>
                                Test price (£)
                                <input
                                  required
                                  type="number"
                                  min="0.5"
                                  max="100"
                                  step="0.01"
                                  value={price || ""}
                                  onChange={(e) => cost(+e.target.value)}
                                />
                              </label>
                            </>
                          )}
                        </div>
                      )}
                      <label className="ownership">
                        <input
                          type="checkbox"
                          checked={original}
                          required
                          onChange={(e) => confirmOriginal(e.target.checked)}
                        />{" "}
                        I own this work and agree to attributed wall shares.
                      </label>
                      <button
                        type="submit"
                        disabled={!original || !caption.trim() || busy}
                      >
                        Publish post
                      </button>
                      <small>{caption.length} / 1800</small>
                    </div>
                  </form>
                )}
                {data.wall ? (
                  <section className="panel">
                    <div className="eyebrow">MEMBER WALL</div>
                    <h3>{data.wall.name}</h3>
                    <p>{data.wall.bio}</p>
                    <small>
                      Creators keep attribution. Enrolled sharers and helpful
                      members can earn from later qualifying activity.
                    </small>
                  </section>
                ) : (
                  <>
                    <h3 id="social-saved">Community feed</h3>
                    <PilotInvite key={profile.id} creator={profile.id}
                      paused={!!(expanded||peer||sharing||open||busy||caption||link||extra||query||draft)}/>
                    <div className="row">
                      {["Latest", "For you", "Following", "My posts","Saved"].map(
                        (x) => (
                          <button
                            className="pill"
                            type="button"
                            key={x}
                            aria-pressed={x === tab}
                            onClick={() => choose(x)}
                          >
                            {x}
                          </button>
                        ),
                      )}
                    </div>
                    {tab === "For you" && (
                      <p>
                        Recommendations use recent posts, topics you liked and
                        creators you follow. Camera and identity data stay
                        separate.
                      </p>
                    )}
                  </>
                )}
                <input
                  type="search"
                  aria-label="Search community"
                  placeholder="Search creators or topics"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
                {!feed.length && (
                  <div className="panel">
                    <h3>{query ? "No matches" : "No posts here yet"}</h3>
                    <p>
                      {tab === "Following"
                        ? "Follow creators from the Latest feed to see their work here."
                        : "Publish a post or check back when members have shared their work."}
                    </p>
                  </div>
                )}
                {feed.map((x) => {
                  const mine = x.creator === profile.id,
                    path = base + x.id,
                    body = mine
                      ? x.caption +
                        " — © " +
                        new Date(x.created).getUTCFullYear() +
                        " " +
                        (x.byline || x.name) +
                        " " +
                        x.link
                      : "";
                  const action = (a: string, undo = false) =>
                    run(async () => {
                      await api(path + "/" + a, {}, undo ? "DELETE" : "POST");
                    });
                  return (
                    <article className="panel" key={x.id}>
                      {!!x.shared && (
                        <div className="credit">
                          <Share2 size={16} /> Shared by {data.wall?.name} ·{" "}
                          {when(x.shared)}
                        </div>
                      )}
                      <div className="row">
                        <span className="avatar">
                          {x.name.slice(0, 1).toUpperCase()}
                        </span>
                        <div>
                          <a
                            className="link"
                            href={"/trust/creators?wall=" + x.creator}
                          >
                            <b>{x.name}</b>
                          </a>
                          <br />
                          <small>
                            {when(x.created)} · {x.topic}
                          </small>
                        </div>
                        {!mine && (
                          <button
                            className="pill"
                            type="button"
                            onClick={() => action("follow", !!x.following)}
                          >
                            {x.following ? "Unfollow" : "Follow"}
                          </button>
                        )}
                      </div>
                      {x.bio && <small>{x.bio}</small>}
                      <p className="posttext">{x.caption}</p>
                      <div className="credit">
                        © {new Date(x.created).getUTCFullYear()}{" "}
                        {x.byline || x.name} · Original creator · {x.shares}{" "}
                        wall {x.shares === 1 ? "share" : "shares"}
                      </div>
                      <div className="row">
                        <button
                          className="pill"
                          type="button"
                          onClick={()=>void run(async()=>{await api("creators/bookmark",{post:x.id,save:!data.saved.includes(x.id)})})} disabled={busy}>
                          {data.saved.includes(x.id)?"Unsave":"Save"}
                        </button>
                        <button type="button" className="pill" aria-label={"Like " + x.likes}
                          disabled={mine || busy}
                          aria-pressed={!!x.liked}
                          onClick={() => action("like", !!x.liked)}
                        >
                          <Heart size={18} />
                          {x.likes}
                        </button>
                        <button
                          type="button"
                          className="pill"
                          onClick={() =>
                            void run(async () => {
                              if (open !== x.id)
                                replies(await api(path + "/comments"));
                              respond(null);
                              toggle(open === x.id ? "" : x.id);
                            })
                          }
                        >
                          <MessageCircle size={18} />
                          {x.replies} {x.replies === 1 ? "Reply" : "Replies"}
                        </button>
                        {!mine && (
                          <button
                            className="pill"
                            type="button"
                            disabled={busy}
                            aria-pressed={!!x.onWall}
                            onClick={() =>
                              void run(
                                async () => {
                                  await api(
                                    path + "/wall",
                                    {},
                                    x.onWall ? "DELETE" : "POST",
                                  );
                                },
                                x.onWall
                                  ? "Removed from your wall"
                                  : "Shared with original credit. See Earnings for eligibility.",
                              )
                            }
                          >
                            <Share2 size={18} />
                            {x.onWall
                              ? "Remove from my wall"
                              : "Share to my wall"}
                          </button>
                        )}
                        {body.trim() && (
                          <button
                            type="button"
                            className="pill"
                            onClick={() => {
                              share(sharing === x.id ? "" : x.id);
                              suggest(body.trim());
                            }}
                          >
                            <Share2 size={18} />
                            Share
                          </button>
                        )}
                        {mine ? (
                          <button
                            type="button"
                            className="pill"
                            aria-label="Delete post"
                            onClick={() => {
                              if (
                                confirm(
                                  "Remove your original post, all wall shares and replies?",
                                )
                              )
                                void run(async () => {
                                  await api(path, {}, "DELETE");
                                });
                            }}
                          >
                            <Trash2 size={17} />
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="pill"
                            aria-label="Report post"
                            onClick={() =>
                              void run(async () => {
                                await api(path + "/report", {});
                              }, "Report recorded")
                            }
                          >
                            <Flag size={17} />
                          </button>
                        )}
                      </div>
                      {sharing === x.id && (
                        <section>
                          <label>
                            Review before sharing
                            <textarea
                              value={draft}
                              onChange={(e) => suggest(e.target.value)}
                            />
                          </label>
                          <div className="row">
                            <button
                              type="button"
                              onClick={() =>
                                navigator.clipboard
                                  .writeText(draft)
                                  .then(() => say("Copied"))
                                  .catch(() =>
                                    say(
                                      "Select the draft and copy it manually",
                                    ),
                                  )
                              }
                            >
                              Copy text
                            </button>
                            <a
                              href={
                                "https://twitter.com/intent/tweet?text=" +
                                encodeURIComponent(draft)
                              }
                              target="_blank"
                              rel="noreferrer"
                            >
                              X
                            </a>
                            <a
                              href={
                                "https://wa.me/?text=" +
                                encodeURIComponent(draft)
                              }
                              target="_blank"
                              rel="noreferrer"
                            >
                              WhatsApp
                            </a>
                            {x.link && (
                              <>
                                <a
                                  target="_blank"
                                  rel="noreferrer"
                                  href={
                                    "https://www.linkedin.com/sharing/share-offsite/?url=" +
                                    encodeURIComponent(x.link)
                                  }
                                >
                                  LinkedIn link
                                </a>
                                <a
                                  target="_blank"
                                  rel="noreferrer"
                                  href={
                                    "https://www.facebook.com/sharer/sharer.php?u=" +
                                    encodeURIComponent(x.link)
                                  }
                                >
                                  Facebook link
                                </a>
                              </>
                            )}
                          </div>
                        </section>
                      )}
                      {open === x.id && (
                        <>
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              const f = e.currentTarget;
                              void run(async () => {
                                await api(path + "/comments", {
                                  body: new FormData(f).get("body"),
                                  parent: parent?.id,
                                });
                                f.reset();
                                respond(null);
                                replies(await api(path + "/comments"));
                              });
                            }}
                          >
                            {parent && (
                              <button
                                type="button"
                                className="pill"
                                onClick={() => respond(null)}
                              >
                                Replying to {parent.name} ×
                              </button>
                            )}
                            <input
                              required
                              name="body"
                              aria-label="Reply"
                              placeholder="Write a reply"
                              maxLength={500}
                            />
                            <button disabled={busy} type="submit">
                              Reply
                            </button>
                          </form>
                          {comments.map((c) => (
                            <div key={c.id} className="discussion">
                              <b>{c.name}</b>{" "}
                              {c.responding && (
                                <strong>to {c.responding} </strong>
                              )}
                              {c.body}
                              {!!c.helpful && <strong> · Helpful reply</strong>}
                              {mine && c.creator !== profile.id && (
                                <button
                                  type="button"
                                  className="pill"
                                  disabled={busy}
                                  onClick={() =>
                                    void run(async () => {
                                      if (c.helpful)
                                        await api(
                                          path + "/helpful?reply=" + c.id,
                                          {},
                                          "DELETE",
                                        );
                                      else
                                        await api(path + "/helpful", {
                                          reply: c.id,
                                        });
                                      replies(await api(path + "/comments"));
                                    }, "Reply eligibility updated for future activity")
                                  }
                                >
                                  {c.helpful
                                    ? "Remove helpful mark"
                                    : "Mark helpful"}
                                </button>
                              )}
                              <button
                                className="pill"
                                type="button"
                                onClick={() => respond(c)}
                              >
                                Reply to {c.name}
                              </button>
                            </div>
                          ))}
                        </>
                      )}
                      {!mine && !!x.monetised && (!!x.price || !!x.ads) && (
                        <div className="rewards">
                          <strong>Member rewards · Test</strong>
                          <small>
                            {!data.studio.enrolled
                              ? "Enable test monetisation in Earnings to participate."
                              : x.onWall || x.recognised
                                ? "Eligible for future events through " +
                                  [
                                    x.onWall ? "wall sharing" : "",
                                    x.recognised ? "helpful replies" : "",
                                  ]
                                    .filter(Boolean)
                                    .join(" and ") +
                                  "."
                                : "Share to your wall or contribute a reply marked helpful by the author. No reward for likes alone."}
                          </small>
                        </div>
                      )}
                      <details className="receipt">
                        <summary>Post attribution</summary>
                        <small>
                          Original post ID · {x.id}
                          <br />
                          Published · {new Date(x.created).toISOString()}
                          <br />
                          Creator ID · {x.creator}
                          <br />
                          {x.receipt
                            ? "SHA-256 record · " + x.receipt
                            : "Earlier post · current profile name displayed"}
                        </small>
                        <p>
                          This records publication in Kinseso. Ownership claims
                          can be disputed.
                        </p>
                        <button
                          type="button"
                          className="pill"
                          onClick={() => {
                            const details = prompt(
                              "Describe the ownership issue and provide a link to the original if available.",
                            );
                            if (details?.trim())
                              void run(async () => {
                                await api(path + "/copyright", { details });
                              }, "Copyright report saved for manual review.");
                          }}
                        >
                          Report copyright issue
                        </button>
                      </details>
                      {x.link && (
                        <a
                          className="source"
                          href={x.link}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <ExternalLink size={18} /> Open on{" "}
                          {new URL(x.link).hostname}
                        </a>
                      )}
                      {!!x.monetised && (
                        <Support
                          price={x.price}
                          premium={x.premium}
                          path={path}
                          mine={mine}
                          run={run}
                          busy={busy}
                        />
                      )}
                      {x.shop && (
                        <a
                          className="source"
                          href={x.shop}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => {
                            if (!mine)
                              void api(path + "/click", {}).catch(() => {});
                          }}
                        >
                          <Store size={18} /> Support {x.name} ·{" "}
                          {new URL(x.shop).hostname}
                        </a>
                      )}
                      {!!x.ads &&
                        !mine &&
                        data.studio.ad &&
                        data.studio.ad.sponsor !== x.creator && (
                          <Placement key={data.studio.ad.id} path={path} ad={data.studio.ad} />
                        )}
                    </article>
                  );
                })}
              </div>
              <div>
                {!data.wall && (
                  <section className="panel coach">
                    <h3>
                      <Sparkles /> Creator Copilot
                    </h3>
                    <p>
                      Local matching model · Review suggestions before
                      publishing.
                    </p>
                    <label>
                      Caption for
                      <select
                        value={platform}
                        onChange={(e) => target(e.target.value)}
                      >
                        {[
                          "Community",
                          "Instagram",
                          "TikTok",
                          "YouTube",
                          "LinkedIn",
                          "X",
                        ].map((x) => (
                          <option key={x}>{x}</option>
                        ))}
                      </select>
                    </label>
                    {caption.trim() ? (
                      <>
                        <strong>{info.topic}</strong>
                        <p>{info.tip}</p>
                        <p className="posttext">{info.caption}</p>
                        <button
                          type="button"
                          disabled={info.caption.length > 1800}
                          onClick={() => write(info.caption)}
                        >
                          Use caption
                        </button>
                        <h4>Income idea</h4>
                        <p>{info.offer}</p>
                      </>
                    ) : (
                      <p>
                        Start writing a post to get caption and income ideas.
                      </p>
                    )}
                  </section>
                )}
                <section className="panel">
                  <h3>{profile.name}</h3>
                  <p>{profile.bio}</p>
                  {Object.entries(data.stats).map(([key, value]) => (
                    <div className="metric" key={key}>
                      {key === "shares" ? "Shares of my posts" : key === "sharedByMe" ? "Posts I shared" : key === "visitors" ? "Unique shop clickers" : key}
                      <b>{value || 0}</b>
                    </div>
                  ))}
                  <p>
                    Stats reflect activity on current posts. Income stays with
                    your provider.
                  </p>
                  <a className="link" href="/trust/creators">
                    Publish an original post
                  </a>
                  <br />
                  <br />
                  <button type="button" onClick={() => edit(true)}>
                    Edit profile
                  </button>
                </section>
              </div>
            </div>
          </>
        ) : null}
      </div>
    </main>
  );
}

function Thread({peer,name}:{peer:string;name:string}){
 const [messages,set]=useState<{id:string;body:string;sender:string;created:number}[]>([])
 const [body,edit]=useState(""),[busy,lock]=useState(false),[error,say]=useState("")
 useEffect(()=>{
  let active=true
  async function read(){
   if(document.hidden||busy)return
   try{const rows=await api("creators/chat",{peer});if(active)set(rows)}
   catch{if(active){set([]);say("Chat unavailable")}}
  }
  void read();const i=setInterval(read,10000);return ()=>{active=false;clearInterval(i)}
 },[peer,busy])
 return <form className="panel" onSubmit={async e=>{
  e.preventDefault();if(busy||!body.trim())return
  lock(true)
  try{set(await api("creators/chat",{peer,body,token:crypto.randomUUID()}));edit("");say("")}
  catch{say("Unable to confirm delivery. Check the thread before retrying.")}
  finally{lock(false)}
 }}>
 <strong>Chat with {name} · Last 50 messages</strong>
 {messages.map(m=><p key={m.id}><b>{m.sender===peer?name:"You"}</b> · {when(m.created)} · {m.body}</p>)}
 <input required maxLength={600} value={body} disabled={busy} onChange={e=>edit(e.target.value)} placeholder="Write a message"/>
 <button disabled={busy}>Send</button><output>{error}</output></form>
}
