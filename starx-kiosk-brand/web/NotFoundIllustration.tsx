import "./not-found.css";

/**
 * Ilustração da página 404: senhor confuso, sentado no deque, que pescou uma caixa "CARGA" cheia de algas.
 * Flat 2D animada em SVG puro (sem biblioteca). Respeita prefers-reduced-motion (ver not-found.css).
 * Uso: <div className="mx-auto w-[300px] md:w-[420px] aspect-[4/3]"><NotFoundIllustration /></div>
 */
export function NotFoundIllustration({ className }: { className?: string }) {
  return (
    <svg role="img" className={className} width="100%" height="100%" aria-label="Senhor confuso sentado no deque: puxou a vara de pesca e, em vez de um peixe, veio uma caixa de carga cheia de algas" viewBox="0 0 400 300" >
<defs><linearGradient id="nf-fd" x1="0" x2="1"><stop offset="0" stopColor="#fff" stopOpacity="0"/><stop offset=".12" stopColor="#fff"/><stop offset=".88" stopColor="#fff"/><stop offset="1" stopColor="#fff" stopOpacity="0"/></linearGradient><mask id="nf-mk"><rect width="400" height="300" fill="url(#nf-fd)"/></mask><clipPath id="nf-tc"><rect x="248" y="118" width="66" height="84" rx="22"/></clipPath></defs>
<g mask="url(#nf-mk)"><g className="wv"><path d="M-100 246q25-10 50 0t50 0t50 0t50 0t50 0t50 0t50 0t50 0t50 0t50 0t50 0t50 0V300H-100z" fill="var(--nf-tint)" opacity="0.9"/><path d="M-100 266q25-8 50 0t50 0t50 0t50 0t50 0t50 0t50 0t50 0t50 0t50 0t50 0t50 0" fill="none" stroke="var(--nf-wat2)" strokeWidth="3" strokeLinecap="round"/></g></g>
<ellipse className="rp" cx="70" cy="256" rx="22" ry="5" fill="none" stroke="var(--nf-wat2)" strokeWidth="2.5"/>
<rect x="150" y="220" width="14" height="52" rx="3" fill="#7D6B54"/>
<rect x="160" y="232" width="236" height="14" rx="4" fill="#A08A6E"/><rect x="160" y="242" width="236" height="8" rx="3" fill="#7D6B54"/>
<rect x="292" y="146" width="84" height="14" rx="3" fill="#7D6B54"/><rect x="292" y="164" width="84" height="14" rx="3" fill="#7D6B54"/><rect x="292" y="182" width="84" height="14" rx="3" fill="#7D6B54"/>
<rect x="232" y="206" width="8" height="26" fill="#7D6B54"/><rect x="364" y="206" width="8" height="26" fill="#7D6B54"/>
<rect x="224" y="198" width="152" height="10" rx="3" fill="#A08A6E"/>
<rect x="318" y="224" width="44" height="8" fill="#E8E2D0"/><rect x="316" y="214" width="48" height="12" rx="3" fill="#C0392B"/><rect x="336" y="219" width="8" height="5" rx="1" fill="#7F1D1D"/>
<rect x="374" y="206" width="14" height="26" rx="4" fill="#B8C0CC"/><rect x="376" y="202" width="10" height="6" rx="2" fill="#64748B"/>
<rect x="248" y="118" width="66" height="84" rx="22" fill="var(--nf-sweater)"/><g clipPath="url(#nf-tc)"><rect x="248" y="150" width="66" height="8" fill="#E8E2D0"/><rect x="248" y="166" width="66" height="8" fill="#E8E2D0"/></g>
<path d="M292 192L226 198" stroke="#6B4A3A" strokeWidth="28" strokeLinecap="round"/><path d="M226 198L224 224" stroke="#6B4A3A" strokeWidth="22" strokeLinecap="round"/>
<path d="M204 224h28v10h-32q-2-8 4-10z" fill="#4A2F22"/>
<path d="M304 140Q312 178 262 188" stroke="var(--nf-sweater)" strokeWidth="16" strokeLinecap="round" fill="none"/><circle cx="258" cy="190" r="8" fill="#F2C9A0"/>
<path d="M262 134Q236 142 222 162" stroke="var(--nf-sweater)" strokeWidth="16" strokeLinecap="round" fill="none"/>
<g className="rod"><path d="M240 184Q150 120 70 28" fill="none" stroke="#7D6B54" strokeWidth="5" strokeLinecap="round"/>
<circle cx="226" cy="174" r="7" fill="#94A3B8"/><rect x="221" y="176" width="10" height="6" rx="2" fill="#64748B"/>
<circle cx="216" cy="164" r="8" fill="#F2C9A0"/>
<g className="sw"><path d="M70 28V150" fill="none" stroke="var(--nf-line)" strokeWidth="2"/><path d="M70 150L46 178M70 150L96 178" stroke="#C9A66B" strokeWidth="3" strokeLinecap="round"/>
<rect x="42" y="176" width="58" height="48" rx="4" fill="#8B7355"/><path d="M42 192h58M42 208h58" stroke="#6E5B43" strokeWidth="3"/><path d="M42 176l10 48M100 176l-10 48" stroke="#6E5B43" strokeWidth="2" opacity=".6"/>
<text x="71" y="204" textAnchor="middle" transform="rotate(-4 71 204)" fontFamily="var(--font-space-grotesk), system-ui, sans-serif" fontWeight="700" fontSize="11" fill="#3B2F22" opacity=".8">CARGA</text>
<path className="al" d="M44 178q12-10 26-4" stroke="var(--nf-alga)" strokeWidth="6" strokeLinecap="round" fill="none"/><path className="al" style={{ animationDelay: ".4s" }} d="M82 176q12-6 20 8" stroke="var(--nf-alga)" strokeWidth="6" strokeLinecap="round" fill="none"/>
<path className="al" d="M52 224q-7 14 0 28q6 10 -2 22" fill="none" stroke="var(--nf-alga)" strokeWidth="6" strokeLinecap="round"/>
<path className="al" style={{ animationDelay: ".3s" }} d="M72 224q7 16 -2 30q-6 12 2 20" fill="none" stroke="var(--nf-alga2)" strokeWidth="6" strokeLinecap="round"/>
<path className="al" style={{ animationDelay: ".6s" }} d="M90 224q-7 14 2 26q4 10 -2 20" fill="none" stroke="var(--nf-alga)" strokeWidth="6" strokeLinecap="round"/>
<circle className="dr" cx="60" cy="228" r="2.8" fill="#7DD3FC"/><circle className="dr" style={{ animationDelay: ".9s" }} cx="84" cy="228" r="2.8" fill="#7DD3FC"/></g></g>
<g className="hd"><circle cx="228" cy="92" r="7" fill="var(--nf-hair)"/><circle cx="280" cy="92" r="7" fill="var(--nf-hair)"/>
<circle cx="254" cy="88" r="28" fill="#F2C9A0"/>
<path d="M227 94Q226 128 254 132Q282 128 281 94Q276 114 254 114Q232 114 227 94z" fill="var(--nf-hair)"/>
<path d="M240 108q14-9 28 0q-14 7-28 0z" fill="#FFFFFF"/><ellipse cx="254" cy="119" rx="4" ry="5" fill="#8B4A4A"/>
<circle cx="256" cy="100" r="6" fill="#E88A7A"/>
<circle cx="244" cy="90" r="5" fill="#fff"/><circle cx="266" cy="90" r="5" fill="#fff"/>
<g className="pp"><circle cx="244" cy="90" r="2.4" fill="#0F172A"/><circle cx="266" cy="90" r="2.4" fill="#0F172A"/></g>
<circle cx="244" cy="90" r="9" fill="none" stroke="#334155" strokeWidth="2.5"/><circle cx="266" cy="90" r="9" fill="none" stroke="#334155" strokeWidth="2.5"/><path d="M253 90h4" stroke="#334155" strokeWidth="2.5"/>
<path d="M233 79L247 73M261 73L275 79" fill="none" stroke="#64748B" strokeWidth="3" strokeLinecap="round"/>
<path d="M226 80Q228 54 254 54Q282 54 284 80z" fill="#3F6C9A"/><path d="M212 82Q232 74 262 78V85Q236 85 212 88z" fill="#2F5278"/></g>
<g className="qm" style={{ animationDelay: "0s" }}><text x="196" y="60" transform="rotate(-12 196 60)" fontFamily="var(--font-space-grotesk), system-ui, sans-serif" fontWeight="700" fontSize="38" fill="#FBBF24">?</text></g><g className="qm" style={{ animationDelay: "0.6s" }}><text x="256" y="34" transform="rotate(8 256 34)" fontFamily="var(--font-space-grotesk), system-ui, sans-serif" fontWeight="700" fontSize="30" fill="#F97316">?</text></g><g className="qm" style={{ animationDelay: "1.2s" }}><text x="298" y="60" transform="rotate(14 298 60)" fontFamily="var(--font-space-grotesk), system-ui, sans-serif" fontWeight="700" fontSize="40" fill="#F97316">?</text></g><g className="qm" style={{ animationDelay: "1.8s" }}><text x="180" y="108" transform="rotate(-20 180 108)" fontFamily="var(--font-space-grotesk), system-ui, sans-serif" fontWeight="700" fontSize="26" fill="var(--nf-accent)">?</text></g>
<g mask="url(#nf-mk)"><g className="wv"><path d="M-100 246q25-10 50 0t50 0t50 0t50 0t50 0t50 0t50 0t50 0t50 0t50 0t50 0t50 0V300H-100z" fill="var(--nf-tint)" opacity="0.5"/></g></g>
</svg>
  );
}
