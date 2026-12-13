import { Users, ArrowRight } from "lucide-react";

export default function SocialLink() {
  return (
    <a href="/trust/creators" className="social-entry">
      <Users size={24} aria-hidden="true" />
      <span>
        <strong>Open Social Hub</strong>
        <small>Share posts, join discussions and explore test earnings</small>
      </span>
      <ArrowRight size={21} aria-hidden="true" />
    </a>
  );
}
