import s from "./not-found.module.css";

/**
 * Ilustração da 404 (Proto-404): uma figura de formas simples olha para uma caixa tracejada vazia, onde a carga deveria
 * estar. Cores do tema nas variáveis --nf-* (not-found.module.css); sem movimento com prefers-reduced-motion.
 */
export function NotFoundArt() {
  return (
    <svg viewBox="0 0 520 340" className={s.art} aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
<rect width="520" height="340" rx="8" fill="var(--nf-bg)"/>
<circle cx="92" cy="86" r="34" fill="var(--nf-deep)" className={s.fl2}/>
<rect x="112" y="60" width="50" height="50" fill="none" stroke="var(--nf-ink)" strokeWidth="1.6" transform="rotate(12 137 85)" className={s.fl}/>
<rect x="46" y="190" width="16" height="16" fill="#FFC928" className={s.fl}/>
<polygon points="40,262 78,262 59,226" fill="none" stroke="var(--nf-ink)" strokeWidth="1.6"/>
<rect x="88" y="222" width="54" height="54" fill="var(--nf-cream)" transform="rotate(-14 115 249)" className={s.fl2}/>
<g className={s.sp}><path d="M452 58l5 14 14-5-9 12 13 8-15 2 2 15-10-11-10 11 2-15-15-2 13-8-9-12 14 5z" fill="var(--nf-ink)"/></g>
<g fill="none" stroke="var(--nf-ink)" strokeWidth="1.4" className={s.sp}><path d="M470 250v44M448 272h44M454 256l32 32M486 256l-32 32"/></g>
<circle cx="404" cy="40" r="5" fill="var(--nf-ink)"/><circle cx="494" cy="150" r="4" fill="#F26B21"/><circle cx="36" cy="150" r="5" fill="#25C2A8"/><circle cx="262" cy="30" r="4" fill="var(--nf-ink)"/>
<rect x="296" y="34" width="12" height="12" fill="#F26B21" transform="rotate(45 302 40)" className={s.fl}/><rect x="498" y="214" width="12" height="12" fill="#25C2A8" transform="rotate(45 504 220)" className={s.fl2}/>
<rect x="30" y="112" width="10" height="10" fill="var(--nf-ink)" transform="rotate(45 35 117)"/>
<g>
<polygon points="190,206 270,206 258,300 232,300 226,236 220,300 190,300" fill="var(--nf-deep)"/>
<polygon points="190,206 200,206 198,300 190,300" fill="#25C2A8"/>
<path d="M230 206v26M190 214h80" stroke="var(--nf-bg)" strokeWidth="1.5" opacity=".6"/>
<path d="M190 300h30v30h-44v-14z" fill="var(--nf-shoe)"/>
<path d="M232 300h26v30h-42v-14z" fill="var(--nf-shoe)" transform="translate(4 0)"/>
<rect x="188" y="124" width="82" height="84" fill="#F26B21" transform="rotate(-8 229 166)"/>
<polygon points="168,144 214,92 232,150" fill="#FFC928"/>
<polygon points="244,138 296,128 262,184" fill="#25C2A8"/>
<g className={s.hd}><circle cx="226" cy="76" r="26" fill="var(--nf-cream)"/><path d="M201 66a25 25 0 0 1 50 0z" fill="var(--nf-shoe)"/>
<text x="226" y="96" textAnchor="middle" fontSize="24" fontWeight="700" fill="#F26B21" fontFamily="var(--family-sans)">?</text></g>
<path d="M280 150l56 22" stroke="#F26B21" strokeWidth="13" strokeLinecap="square"/><circle cx="341" cy="174" r="8" fill="var(--nf-cream)"/>
</g>
<g className={s.fl}>
<path d="M352 118l58-18 50 18v76l-50 20-58-20z" fill="none" stroke="var(--nf-ink)" strokeWidth="2.4" className={s.dsh} strokeLinejoin="round"/>
<path d="M352 118l58 20 50-20M410 138v76" fill="none" stroke="var(--nf-ink)" strokeWidth="2" className={s.dsh} strokeLinejoin="round" opacity=".7"/>
<text x="408" y="184" textAnchor="middle" fontSize="12" fontWeight="700" letterSpacing="1.5" fill="var(--nf-ink)" opacity=".75" fontFamily="var(--family-mono)">VAZIO</text>
</g>
<ellipse cx="408" cy="300" rx="52" ry="7" fill="#131313" opacity=".16"/>
<g className={s.pu}><circle cx="402" cy="62" r="15" fill="#FFC928"/><text x="402" y="70" textAnchor="middle" fontSize="22" fontWeight="700" fill="#131313" fontFamily="var(--family-sans)">?</text></g>
    </svg>
  );
}
