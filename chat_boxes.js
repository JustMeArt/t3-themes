// What the New York and the cloud themes share: T3's colour roles, the parts of the chat, and the css that puts the picture behind it.
// Every role is set: T3 fills what the second appearance leaves out with its own pink.
const roles = p => ({ canvas: p.side, chrome: p.side, sidebar: p.side, toolbar: p.side, terminalBackground: p.side, surface: p.paper, surfaceRaised: p.raised, surfaceOverlay: p.raised,
  text: p.ink, toolbarForeground: p.ink, toolbarControlForeground: p.ink, secondaryForeground: p.ink, accentSurfaceForeground: p.ink, sidebarForeground: p.ink, terminalForeground: p.ink, codeForeground: p.ink, searchMatchForeground: p.ink,
  textMuted: p.mute, mutedForeground: p.mute, placeholder: p.mute, iconMuted: p.mute, sidebarMutedForeground: p.mute, secondaryLabel: p.label,
  border: p.line, toolbarBorder: p.line, sidebarBorder: p.line, input: p.edge, terminalScrollbar: p.line, terminalScrollbarHover: p.edge,
  secondary: p.hover, muted: p.hover, toolbarControl: p.hover, sidebarRowHover: p.hover, sidebarControlSurface: p.hover, accentSurface: p.active, toolbarControlHover: p.active, sidebarRowActive: p.active, sidebarRowSelected: p.active, terminalSelection: p.active, searchMatchBackground: p.active,
  accent: p.accent, focus: p.accent, update: p.accent, messageAction: p.accent, terminalCursor: p.accent, searchMatchActiveBackground: p.accent, messageActionHover: p.accent2, updateForeground: p.accent2, updateSurface: p.active,
  accentForeground: p.onAccent, messageActionForeground: p.onAccent, searchMatchActiveForeground: p.onAccent, messageSurface: p.me, messageForeground: p.meInk, codeBackground: p.code,
  error: p.error, errorForeground: p.error, errorSurface: p.errorBg, warning: p.warn, warningForeground: p.warn, warningSurface: p.active });

const AREA = '[data-workspace-area="conversation"]', TEXT = '[data-message-role="assistant"] .chat-markdown', ME = '[data-user-message-bubble]';
const ROW = '[data-timeline-row-kind]:not([data-timeline-row-kind="message"],[data-timeline-row-kind="viewed-images"])>*';   // tool lines, "Worked for …", pages, notices
const NOW = ':is([data-thread-now-line],[data-chat-thread-status-line])', MORE = '.messages-timeline-row-frame button:not([data-timeline-row-id] *)', PICS = '[data-timeline-row-kind="viewed-images"] [data-image-gallery]';
const PAGE = '[data-timeline-row-kind][data-timeline-row-kind="html-render"]>*,[data-timeline-row-kind][data-timeline-row-kind="mcp-app"]>*';   // twice, to win over ROW
const HOVER = '[data-message-role="assistant"]>div>div:last-child:has(>button),[data-user-message-bubble]+div>div';   // time and copy buttons under a message
const SHELL = '[data-slot="composer-shell"]::before', CARD = '[data-thread-details-card],[data-slot="alert"],[data-scroll-to-end]', SEND = '[data-chat-composer-form] button[type="submit"]';
const HERO = '[data-chat-composer-stack] h1', HERO2 = '[data-chat-composer-stack] div:has(>div>h1)>p';                       // the question on an empty thread

// The animated picture (w x h dots, day above night) fills the chat in whole dots; left (0-1) and top (%) say which part stays in view.
// Under it: every part of the chat as wide as its text, with nothing of T3's own boxes left. Colours and edges come from the theme.
const base = (w, h, left, top) => `${AREA}{isolation:isolate;overflow:clip;background:var(--ny-sky)!important}
${AREA}::before{content:"";position:absolute;z-index:-1;pointer-events:none;--w:round(up,max(100%,(100vh - var(--chat-header-height,0px))*${w / h}),${w}px);width:var(--w);aspect-ratio:${w}/${h};left:round((100% - var(--w))*${left},1px);top:round(${top}%,1px);transform:translateY(round(-${top}%,1px));background:var(--theme-background-image) 0 0/100% 200% no-repeat;image-rendering:pixelated}
.dark ${AREA}::before{background-position:0 100%}
.messages-timeline-scroll{background:transparent!important;height:calc(100% + 2rem)!important}
${AREA}>:has(>.messages-timeline-scroll){height:calc(100% - 2rem)!important;overflow:clip}
@media (max-width:1500px){:root[data-chat-width="comfortable"]{--chat-content-max-width:38rem}}
@media (prefers-reduced-motion:reduce){${AREA}::before{display:none}}
${TEXT} a[href^="http"]{color:var(--primary)}
${TEXT},${ROW},${HOVER}{box-sizing:border-box;width:fit-content!important;max-width:calc(100% - var(--in) - var(--in))!important;margin-inline:var(--in)!important}
${TEXT},${HOVER}{--in:calc(var(--ny-in) - .25rem)}
${ROW},[data-user-message-bubble]+div>div{--in:var(--ny-in)}
${PAGE},[data-timeline-row-kind]>:has([role="region"],iframe){width:auto!important}
${ROW}{border:0!important}
${NOW},${MORE}{width:fit-content!important}
${NOW}{margin-inline:calc(max(0px,50% - var(--chat-content-max-width)/2) + var(--ny-in)) auto!important}
${MORE}{margin-inline:auto!important}
${PICS}{margin:4px var(--ny-in) 12px;padding:0!important}
[data-user-message-bubble]+div{padding:0!important}
[data-slot="composer-host"]::before,[data-slot="composer-host"]::after,[data-chat-composer-main-surface]::after{display:none!important}
${SHELL}{display:block!important}
[data-slot="composer-context-strip"]{background:none!important;backdrop-filter:none!important}
${HERO},${HERO2}{width:fit-content!important;margin-inline:auto!important}`;

module.exports = { roles, base, AREA, TEXT, ME, ROW, NOW, MORE, PICS, PAGE, HOVER, SHELL, CARD, SEND, HERO, HERO2 };
