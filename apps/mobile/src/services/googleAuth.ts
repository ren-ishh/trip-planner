import { openAuthSessionAsync } from 'expo-web-browser';
import { createPKCE,callbackCode } from './googleAuthCore';
import { prepareGoogleAuth,exchangeGoogleAuth } from './cloud';

export async function signInGoogle(){
 const redirect='tripplanner://oauth-callback';
 const {verifier,challenge}=await createPKCE();
 const url=await prepareGoogleAuth(redirect,challenge);
 const result=await openAuthSessionAsync(url,redirect);
 if(result.type!=='success')return false;
 const code=callbackCode(result.url,redirect);
 if(!code)throw Error('Google sign-in was cancelled or the callback was invalid.');
 await exchangeGoogleAuth(code,verifier);return true;
}
export async function finishGoogleWebCallback():Promise<boolean>{return false;}
