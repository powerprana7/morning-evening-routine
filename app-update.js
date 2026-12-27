// 새 버전 알림 + 업데이트 내역 — 웹 앱 공용 (2026-12-28). 정본은 startpage web/app-update.js 이고, 다른 도메인의 앱은 이 파일을 그대로 복사해 쓴다.
//
//   <script src="/app-update.js" data-log="/okr/app/updates.js" defer></script>
//   <button type="button" data-app-updates>업데이트 내역</button>      ← 누르면 내역 창이 열린다. 없으면 AppUpdate.open() 을 부른다
//
//   data-log    내역 파일 — export const 업데이트 = [{ 날: '2026-12-28', 한일: ['한 줄, 40자 안'] }, …] (새것이 위)
//   data-watch  더 볼 파일 주소들(빈칸으로 나눔). 이 화면이 부르는 같은 도메인의 js · css 와 내역 파일은 적지 않아도 본다
//   data-page   적으면 화면 주소(HTML)도 본다 — 코드가 HTML 안에 있을 때. 자료가 섞여 매번 달라지는 HTML 에는 쓰지 않는다
//   data-foot   적으면 화면 맨 아래에 「업데이트 내역」 글자 단추를 붙인다. 값은 그 밑에 비울 높이(px, 기본 24) — 아래 고정 단추 줄이 있으면 크게
//   data-quiet  적으면 새 버전 확인을 하지 않는다(내역 창만) — 새 버전 알림이 이미 있는 화면
//
// 화면을 열 때의 지문(etag)을 적어 두고, 탭으로 돌아올 때와 30분마다 다시 물어 달라졌으면 아래에 알린다. 저절로 새로 열지 않는다 — 적던 글이 사라지지 않게.
(() => {
  const 나 = document.currentScript, 내역 = 나?.dataset.log || '';
  if (window.AppUpdate) return;
  const 사이 = 30 * 60 * 1000, 처음 = new Map();
  let 본때 = 0, 닫은 = '', 보는중 = false;

  const 볼것 = () => {
    const 들 = [...document.querySelectorAll('script[src], link[rel~="stylesheet"][href]')].map((e) => e.src || e.href);
    if (내역) 들.push(내역);
    if (나?.dataset.watch) 들.push(...나.dataset.watch.split(/\s+/).filter(Boolean));
    const 주소 = 들.map((s) => new URL(s, location.href)).filter((u) => u.origin === location.origin && /^https?:$/.test(u.protocol)).map((u) => u.pathname);
    if (나 && 'page' in 나.dataset) 주소.push(location.pathname);
    return [...new Set(주소)];
  };
  const 해시 = async (글) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(글)))].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
  /** 서버에 지금 있는 파일의 지문. 모르면 null — 끊김 · 로그인 풀림을 새 버전으로 보지 않는다 */
  async function 지문(주소) {
    try {
      let r = await fetch(주소, { method: 'HEAD', cache: 'no-store', credentials: 'same-origin' });
      if (r.redirected) return null;
      const 표 = r.ok && (r.headers.get('etag') || r.headers.get('last-modified'));
      if (표) return 표.replace(/^W\//, '').replace(/-(?:gzip|br|zstd)(?="?$)/, '');
      r = await fetch(주소, { cache: 'no-store', credentials: 'same-origin' });
      return r.ok && !r.redirected ? await 해시((await r.text()).replace(/\?v=[\w.-]+/g, '')) : null;   // ?v= 만 바뀐 HTML 은 같은 것으로 본다 — 부르는 파일은 따로 본다
    } catch { return null; }
  }
  async function 확인() {
    if (보는중 || document.hidden) return false;
    보는중 = true; 본때 = Date.now();
    try {
      const 값 = await Promise.all(볼것().map(async (p) => [p, await 지문(p)]));
      const 바뀜 = 값.filter(([p, v]) => v && 처음.has(p) && 처음.get(p) !== v);
      for (const [p, v] of 값) if (v && !처음.has(p)) 처음.set(p, v);
      const 표 = 바뀜.map((x) => x.join()).join();
      if (바뀜.length && 표 !== 닫은) 알림(표);
      return !!바뀜.length;
    } finally { 보는중 = false; }
  }

  // ── 모양 — 앱의 CSS 와 섞이지 않게 shadow DOM 에 그린다 ──
  let 뿌리;
  const 틀 = () => {
    if (뿌리) return 뿌리;
    const 집 = document.createElement('div');
    집.id = 'app-update';
    document.body.append(집);
    뿌리 = 집.attachShadow({ mode: 'open' });
    뿌리.innerHTML = `<style>
:host { all: initial; --bg: #fff; --ink: #17171b; --sub: #6b6b76; --line: #e4e4ea; color-scheme: light; }
:host([data-dark]) { --bg: #232329; --ink: #f3f3f6; --sub: #a4a4b0; --line: #3a3a43; color-scheme: dark; }
* { box-sizing: border-box; font-family: Pretendard, "Pretendard Variable", -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif; }
button { font-size: 14px; cursor: pointer; border: 0; background: none; color: inherit; min-height: 44px; }
.bar { position: fixed; z-index: 2147483000; left: 50%; bottom: calc(76px + env(safe-area-inset-bottom)); transform: translateX(-50%); display: flex; align-items: center; gap: 4px; max-width: calc(100vw - 24px); padding: 0 4px 0 16px; border-radius: 10px; background: #17171b; color: #fff; font-size: 14px; box-shadow: 0 6px 24px #0004; white-space: nowrap; }
.bar[hidden] { display: none; }
.bar .go { padding: 0 10px; font-weight: 700; text-decoration: underline; text-underline-offset: 3px; } .bar .x { width: 44px; font-size: 18px; }
dialog { width: min(440px, calc(100vw - 32px)); max-height: min(640px, calc(100dvh - 48px)); padding: 0; border: 1px solid var(--line); border-radius: 12px; background: var(--bg); color: var(--ink); overflow: auto; }
dialog::backdrop { background: #0006; }
.h { position: sticky; top: 0; display: flex; align-items: center; justify-content: space-between; padding: 6px 6px 6px 20px; background: var(--bg); border-bottom: 1px solid var(--line); }
.h h2 { margin: 0; font-size: 17px; } .h button { width: 44px; font-size: 20px; color: var(--sub); }
.l { padding: 4px 20px 16px; font-size: 14px; } section { padding: 14px 0; border-bottom: 1px solid var(--line); } section:last-child { border: 0; }
h3 { margin: 0; font-size: 14.5px; font-variant-numeric: tabular-nums; } h3 small { margin-left: 6px; font-size: 12.5px; font-weight: 500; color: var(--sub); }
ul { margin: 6px 0 0; padding: 0; list-style: none; line-height: 1.7; word-break: keep-all; overflow-wrap: anywhere; } p { color: var(--sub); }
</style><div class="bar" role="status" hidden><span>새 버전이 나왔습니다</span><button type="button" class="go">새로고침</button><button type="button" class="x" aria-label="닫기">×</button></div>
<dialog aria-label="업데이트 내역"><div class="h"><h2>업데이트 내역</h2><button type="button" aria-label="닫기">×</button></div><div class="l"></div></dialog>`;
    뿌리.querySelector('.go').onclick = () => location.reload();
    const 창 = 뿌리.querySelector('dialog');
    창.onclick = (e) => { if (e.target === 창 || e.target.closest('.h button')) 창.close(); };
    창.addEventListener('keydown', (e) => e.stopPropagation());   // 창이 열린 동안 화면의 단축키가 먹지 않게
    return 뿌리;
  };
  /** 앱이 어두운 화면이면 내역 창도 어둡게 — 바탕색으로 가린다 */
  const 어둡나 = () => {
    for (const e of [document.body, document.documentElement]) {
      const m = getComputedStyle(e).backgroundColor.match(/^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)/);
      if (m && m[4] !== '0') return (+m[1] * 299 + +m[2] * 587 + +m[3] * 114) / 1000 < 110;
    }
    return false;
  };
  function 알림(표) {
    const 줄 = 틀().querySelector('.bar');
    줄.hidden = false;
    줄.querySelector('.x').onclick = () => { 줄.hidden = true; 닫은 = 표; };
  }
  const 글자 = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  async function 열기() {
    const 창 = 틀().querySelector('dialog'), 칸 = 창.querySelector('.l');
    창.getRootNode().host.toggleAttribute('data-dark', 어둡나());
    칸.innerHTML = '<p>불러오는 중</p>';
    if (!창.open) 창.showModal();
    try {
      const { 업데이트 } = await import(`${new URL(내역, location.href)}?t=${Date.now()}`);
      칸.innerHTML = 업데이트.map((x, i) => `<section><h3>v${글자(x.날.slice(2).replaceAll('-', '.'))}${i ? '' : ' <small>최신 버전</small>'}</h3><ul>${x.한일.map((s) => `<li>${글자(s)}</li>`).join('')}</ul></section>`).join('');
    } catch { 칸.innerHTML = '<p>불러오지 못했습니다. 잠시 뒤 다시 열어 주세요.</p>'; }
  }

  window.AppUpdate = { open: 열기, check: 확인 };
  document.addEventListener('click', (e) => { if (e.target.closest?.('[data-app-updates]')) { e.preventDefault(); 열기(); } });
  /** data-foot — 화면이 다시 그려도 남도록 body 끝에 붙인다 */
  if (나 && 'foot' in 나.dataset) {
    const 붙이기 = () => {
      const 칸 = document.createElement('div'), b = document.createElement('button');
      칸.id = 'app-update-foot';
      칸.style.cssText = `display:flex;justify-content:center;padding:4px 0 calc(${Number(나.dataset.foot) || 24}px + env(safe-area-inset-bottom))`;
      b.type = 'button'; b.textContent = '업데이트 내역'; b.setAttribute('data-app-updates', '');
      b.style.cssText = 'min-height:44px;width:auto;margin:0;padding:0 12px;border:0;border-radius:0;background:none;box-shadow:none;font-family:inherit;font-size:12.5px;font-weight:500;color:#8a8a94;text-decoration:underline;text-underline-offset:3px;cursor:pointer';
      칸.append(b);
      document.body.append(칸);
    };
    if (document.body) 붙이기(); else addEventListener('DOMContentLoaded', 붙이기);
  }
  if (나 && 'quiet' in 나.dataset) return;
  const 시작 = () => 확인();
  if (document.readyState === 'complete') 시작(); else addEventListener('load', 시작);
  const 돌아옴 = () => { if (!document.hidden && Date.now() - 본때 > 60 * 1000) 확인(); };
  document.addEventListener('visibilitychange', 돌아옴);
  addEventListener('pageshow', (e) => { if (e.persisted) 확인(); });
  setInterval(확인, 사이);
})();
