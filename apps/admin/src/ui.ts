/**
 * Shared Tailwind class strings for the admin UI's repeated primitives.
 * Keeps utility markup DRY and consistent without reintroducing semantic CSS
 * classes. Color/radius/font tokens (app, surface, body, line, accent, …) are
 * defined in styles.css via `@theme`.
 */

/** Join class fragments, dropping falsy ones — for conditional utilities. */
export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

/* ---- Layout shell ---- */
export const appShell = 'flex h-full bg-app';
// Static column on md+; a slide-in overlay drawer on mobile (App.tsx toggles
// the translate class). `bg-app` gives the drawer a solid backing on mobile —
// on desktop it just matches the canvas it already sits on.
export const sidebar =
  'fixed inset-y-0 left-0 z-40 flex w-[232px] shrink-0 flex-col bg-app px-3 py-[18px] text-side-text transition-transform duration-200 ease-out';
// Applied unless the user collapsed the menu — without it, the sidebar keeps
// its off-canvas mobile positioning on desktop too, i.e. stays hidden.
export const sidebarDesktop = 'md:static md:z-auto md:translate-x-0';
export const collapseBtn =
  'absolute -right-[18px] hidden cursor-pointer items-center justify-center rounded-lg px-[7px] pr-3 py-1 text-lg leading-none text-white bg-white/[0.26] transition-colors hover:bg-white hover:text-app md:flex';
// Half-pill on the left screen edge that brings the menu back.
export const expandTab =
  'fixed left-0 top-1/2 z-30 hidden -translate-y-1/2 cursor-pointer items-center rounded-r-lg bg-app px-1.5 py-3.5 text-sm text-side-text shadow-lg transition-colors hover:text-white md:flex';
export const backdrop = 'fixed inset-0 z-30 bg-black/50 md:hidden';
export const mainCol = 'flex min-w-0 flex-1 flex-col';
export const mobileBar =
  'flex items-center gap-3 px-4 py-3 text-side-text md:hidden';
export const hamburger =
  'flex items-center justify-center rounded-lg p-1.5 text-2xl leading-none text-side-text transition-colors hover:bg-white/[0.06]';
export const brand =
  'relative mb-4 flex cursor-pointer items-center gap-2.5 px-2.5 pb-5 pt-1.5 text-[17px] font-extrabold tracking-[-0.02em] text-side-text';
export const sidebarNav = 'flex flex-1 flex-col gap-[3px]';
export const navSection =
  'px-3 pb-[5px] pt-4 text-[10px] font-bold uppercase tracking-[0.12em] text-side-muted opacity-65';
export const themeToggle =
  'mb-1 flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-[9px] text-left font-semibold text-side-muted transition-colors hover:bg-white/[0.06] hover:text-side-text';
export const sidebarFooter =
  'mt-2 border-t border-white/[0.07] px-3 pb-0.5 pt-3 text-xs text-side-muted';
export const sidebarFooterLink = 'text-side-muted underline';
// Left padding is dropped only while the sidebar is visible (it provides the
// gap); with the menu collapsed the card needs its own breathing room.
export const content = 'flex min-w-0 flex-1 p-2.5';
export const contentBesideSidebar = 'md:pl-0';
export const contentCard =
  'min-w-0 flex-1 overflow-y-auto rounded-card border border-line bg-surface shadow-[var(--shadow-card)]';

/** Sidebar nav button — active rides a white overlay, idle is muted. */
export function navBtn(active: boolean): string {
  return cx(
    'flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-[9px] text-left font-normal transition-colors',
    active
      ? 'bg-white/10 text-white'
      : 'text-side-muted hover:bg-white/[0.06] hover:text-side-text',
  );
}

/* ---- Page scaffolding ---- */
export const page = 'mx-auto max-w-[1000px] px-4 pb-20 pt-6 md:px-[34px] md:pt-[30px]';
export const pageHeader =
  'mb-[22px] flex flex-wrap items-center justify-between gap-4';
export const pageTitle = 'inline-block text-[22px] tracking-[-0.01em]';
export const headerGroup = 'flex flex-wrap items-center gap-3';
export const headerActions = 'flex flex-wrap items-center gap-2.5';
export const muted = 'text-muted';
export const savedNote = 'text-[13px] font-semibold text-success';
export const errorText = 'text-[13px] text-danger';

/* ---- Buttons ---- */
export const btn =
  'inline-block cursor-pointer rounded-lg border border-line bg-surface px-3.5 py-2 text-[13px] font-semibold text-body no-underline transition-all hover:border-muted disabled:cursor-not-allowed disabled:opacity-40';
// The color utilities are marked important (v4 `!` suffix) so they win over
// `btn`'s own bg/text/border — conflicting same-property utilities don't
// resolve by className order, only by importance or stylesheet order.
export const btnPrimary =
  'border-[#1a1d27]! bg-[#1a1d27]! text-white! hover:brightness-[1.15] dark:border-white! dark:bg-white! dark:text-[#14171f]!';
export const btnSmall = 'px-2.5 py-[5px] text-xs';
export const btnDanger = 'text-danger';

/* ---- Cards ---- */
export const card = 'rounded-xl border border-line bg-surface-2 px-5 py-[18px]';
export const cardTitle = 'mb-2.5 text-[15px] font-bold';
export const cards = 'flex flex-col gap-3';
export const formCard = cx(
  card,
  'flex flex-wrap items-center justify-between gap-3.5 hover:border-muted',
);
export const formCardMain = 'min-w-[220px] flex-1 cursor-pointer';
export const formCardActions = 'flex flex-wrap gap-2';

/* ---- Tabs ---- */
// Scrolls horizontally on narrow screens rather than overflowing the card.
export const tabs = 'mb-5 flex gap-0.5 overflow-x-auto border-b border-line';
export function tabBtn(active: boolean): string {
  return cx(
    'shrink-0 cursor-pointer whitespace-nowrap border-b-2 px-4 py-2.5 text-[13px] font-semibold',
    active ? 'border-accent text-body' : 'border-transparent text-muted hover:text-body',
  );
}

/* ---- Form inputs ---- */
export const field =
  'rounded-lg border border-line bg-surface px-2.5 py-2 text-[13px] text-body placeholder:text-muted focus:border-accent focus:outline-none';
export const fieldColor =
  'h-[30px] w-11 cursor-pointer rounded-lg border border-line bg-surface-2 p-0.5';
// For inputs sitting on a raised (surface-2) card — white so they pop against
// the gray. Important-flagged: same-property utilities don't resolve by
// className order.
export const fieldOnRaised = 'bg-surface!';
export const grow = 'min-w-[140px] flex-1';
export const check =
  'inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap';
export const accent = 'accent-accent';
export const titleInput =
  'w-full rounded-lg border border-transparent bg-transparent px-2.5 py-1 text-xl font-bold text-body hover:border-line focus:border-line focus:outline-none sm:w-auto sm:min-w-[280px]';
export const descInput =
  'mb-[18px] -mt-3 w-full rounded-lg border border-transparent bg-transparent px-2.5 py-1 text-muted hover:border-line focus:border-line focus:outline-none';

/* ---- Fields editor ---- */
export const fieldsEditor = 'flex flex-col items-start gap-2.5';
// Raised fill (not surface) so field cards read against the white card canvas.
export const fieldCard =
  'flex w-full flex-col gap-2 rounded-xl border border-line bg-surface-2 px-5 py-[18px]';
export const fieldRow = 'flex flex-wrap items-center gap-2';

/* ---- Settings ---- */
export const settingsGrid = 'flex flex-col gap-3.5';
export const settingRow = 'my-2.5 flex flex-wrap items-center gap-3.5';
export const settingLabel = 'min-w-[170px] text-muted';
export const settingCol = 'my-2.5';
export const settingColLabel = 'mb-1.5 block text-muted';
export const presetRow = 'flex flex-wrap gap-2.5';
export const preset =
  'inline-flex cursor-pointer items-center gap-2 rounded-[10px] border-2 px-4 py-2.5 text-[13px] font-semibold';
export const presetDot = 'h-3 w-3 rounded-full';

/* ---- Code ---- */
export const codeBlock =
  'my-2.5 block whitespace-pre-wrap break-all rounded-lg border border-line bg-surface-2 px-3.5 py-3 font-mono text-xs';
export const codeInline = 'font-mono text-xs text-accent dark:text-accent-soft';

/* ---- Marketplace (LLM + speech providers) ---- */
export const marketplaceBlurb = 'mb-5 -mt-2 max-w-[720px] text-muted';
export const marketplace =
  'grid grid-cols-1 gap-3.5 sm:grid-cols-[repeat(auto-fill,minmax(340px,1fr))]';
export const providerCard = cx(card, 'flex flex-col gap-2.5');
export const providerActive = 'border-accent! ring-1 ring-accent';
export const providerHead = 'flex items-start justify-between gap-2.5';
export const vendor = 'text-xs text-muted';
export const activePill =
  'whitespace-nowrap rounded-full bg-success/[0.14] px-2.5 py-1 text-[11px] font-bold text-success';
export const providerDesc = 'm-0 flex-1 text-[13px] text-muted';
export const providerConfig = 'border-t border-line pt-1';
export const providerRow = 'my-2 flex flex-wrap items-center gap-3.5';
export const providerRowLabel = 'min-w-[130px] text-xs text-muted';
export const providerFoot = 'flex flex-wrap items-center gap-2.5';
export const fieldHint = 'mb-2 mt-0.5 text-[11.5px] leading-[1.45] text-muted';
export const marketplaceFooter = 'mt-[22px] text-[13px] text-muted';
export function testResult(ok: boolean): string {
  return cx(
    'm-0 rounded-lg bg-surface-2 px-3 py-2 text-[12.5px]',
    ok ? 'text-success' : 'text-danger',
  );
}

/* ---- Badges ---- */
export const badge =
  'rounded-[5px] bg-surface-2 px-2 py-[3px] text-[10px] font-bold uppercase tracking-[0.05em] text-muted';
const BADGE_VARIANTS: Record<string, string> = {
  free: 'bg-success/[0.12] text-success',
  local: 'bg-success/[0.12] text-success',
  'open-source': 'bg-success/[0.12] text-success',
  'api-key': 'bg-[#d4a02024] text-[#c98a12] dark:bg-[#ffd76e1a] dark:text-[#ffd76e]',
  cloud: 'bg-[#d4a02024] text-[#c98a12] dark:bg-[#ffd76e1a] dark:text-[#ffd76e]',
};
export const badges = 'flex flex-wrap gap-1.5';
export function badgeClass(name: string): string {
  const slug = name.toLowerCase().replace(/[^a-z]+/g, '-');
  return cx(badge, BADGE_VARIANTS[slug]);
}

/* ---- Submissions table ---- */
export const tableWrap = 'overflow-x-auto rounded-xl border border-line';
export const table =
  'w-full border-collapse text-[13px] [&_tbody_tr:last-child>td]:border-0';
export const th =
  'border-b border-line bg-surface-2 px-3.5 py-2.5 text-left text-[11px] uppercase tracking-[0.06em] text-muted';
export const td = 'border-b border-line px-3.5 py-2.5 text-left align-top';
export const transcript = 'rounded-lg bg-surface-2 px-4 py-3';
