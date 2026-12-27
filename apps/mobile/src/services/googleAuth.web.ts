import { createPKCE,callbackCode } from './googleAuthCore';
import { prepareGoogleAuth,exchangeGoogleAuth } from './cloud';
const key='wayfinder-pending-pkce';
export async function signInGoogle(){
 const redirect=location.origin+'/oauth-callback';
 const {verifier,challenge}=await createPKCE();
 const url=await prepareGoogleAuth(redirect,challenge);
 sessionStorage.setItem(key,JSON.stringify({verifier,created:Date.now(),redirect}));
 location.assign(url);return false;
}
export async function finishGoogleWebCallback(){
 const saved=sessionStorage.getItem(key);
 sessionStorage.removeItem(key);
 const url=location.href;
 // Authorization codes are single-use; remove them before other navigation.
 history.replaceState(null,'',location.pathname);
 if(!saved)return false;
 const pending=JSON.parse(saved) as {verifier:string;created:number;redirect:string};
 if(Date.now()-pending.created>10*60000||pending.redirect!==location.origin+'/oauth-callback')return false;
 const code=callbackCode(url,pending.redirect);
 if(!code)return false;
 await exchangeGoogleAuth(code,pending.verifier);return true;
}
