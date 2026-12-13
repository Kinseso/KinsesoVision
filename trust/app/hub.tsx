import {
  Video,
  CloudCheck,
  MessagesSquare,
  Camera,
  ScanLine,
  IdCard,
  ListChecks,
  CreditCard,
  Settings,
  LayoutDashboard,
  ChevronRight,
} from "lucide-react";
const modules = [
  [
    "Cloud Vault",
    "Play, protect or export verified recordings.",
    "/trust/app/evidence",
    CloudCheck,
  ],
  [
    "SecureStream",
    "Connect a video source and start recording.",
    "/trust/app/live",
    Video,
  ],
  [
    "Social Hub",
    "Publish original work, visit walls and explore earnings.",
    "/trust/creators",
    MessagesSquare,
  ],
  [
    "Dashboard",
    "Check alerts, storage and recent captures.",
    "/trust/app/dashboard",
    LayoutDashboard,
  ],
  ["Devices", "Register a camera or revoke access.", "/trust/app/devices", Camera],
  [
    "KSEE & incidents",
    "Review motion alerts and manage cases.",
    "/trust/app/incidents",
    ScanLine,
  ],
  [
    "ArrivalID",
    "Manage your optional test profile and consent.",
    "/trust/app/arrival-id",
    IdCard,
  ],
  [
    "Gateway",
    "Prepare for arrival and try partner referrals.",
    "/trust/app/gateway",
    ListChecks,
  ],
  [
    "Billing",
    "Review pilot plans and storage limits.",
    "/trust/app/billing",
    CreditCard,
  ],
  [
    "Settings",
    "Manage privacy, alerts and sign-in.",
    "/trust/app/settings",
    Settings,
  ],
] as const;
export function Hub() {
  return (
    <main className="hub">
      <div className="wrap">
        <div className="hubintro">
          <div className="eyebrow">KINSESO TRUSTCLOUD</div>
          <h1>Your workspace</h1>
          <p>
            Open a service with your Kinseso account. Your camera footage and
            ArrivalID records stay separate from your social wall.
          </p>
        </div>
        <div className="hubgrid">
          {modules.map(([title, desc, href, Icon]) => (
            <a key={href} href={href}>
              <span>
                <Icon size={26} />
              </span>
              <div>
                <h3>{title}</h3>
                <p>{desc}</p>
              </div>
              <ChevronRight size={20} />
            </a>
          ))}
        </div>
      </div>
    </main>
  );
}
