/**
 * Inline <head> script that moves www visitors to the apex domain.
 *
 * Storage and cookies are per origin, so a server redirect would strand guest
 * progress (or a session) saved on www. Only a visitor with nothing stored there
 * is moved. sessionStorage counts too: a running mock test lives in it. The `sb-`
 * cookies cover both a session and a sign-in still in progress.
 *
 * If storage is blocked the script throws and the visitor stays on www.
 */
export const WWW_REDIRECT_SCRIPT = `try{if(location.hostname==='www.kangalearner.com.au'&&!localStorage.length&&!sessionStorage.length&&!/(^|; )sb-/.test(document.cookie))location.replace('https://kangalearner.com.au'+location.pathname+location.search+location.hash)}catch(e){}`;
