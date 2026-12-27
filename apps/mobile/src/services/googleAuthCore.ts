import { CryptoDigestAlgorithm,CryptoEncoding,digestStringAsync,getRandomBytesAsync } from 'expo-crypto';
export async function createPKCE(){
 const verifier=Array.from(await getRandomBytesAsync(32),b=>b.toString(16).padStart(2,'0')).join('');
 const base=await digestStringAsync(CryptoDigestAlgorithm.SHA256,verifier,{encoding:CryptoEncoding.BASE64});
 return {verifier,challenge:base.replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')};
}
export function callbackCode(url:string,expected:string){
 try{
  const parsed=new URL(url),redirect=new URL(expected);
  if(parsed.protocol!==redirect.protocol||parsed.host!==redirect.host||parsed.pathname!==redirect.pathname)return null;
  return parsed.searchParams.get('code');
 }catch{return null;}
}
