import { useEffect,useRef,useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { finishGoogleWebCallback } from '@/services/googleAuth';
import { ActionButton } from '@/components/ActionButton';
import { Txt,ui } from '@/components/Wayfinder';
export default function OAuthCallback(){
 const started=useRef(false);
 const [text,setText]=useState('Connecting your account…');
 useEffect(()=>{
  if(started.current)return;started.current=true;
  void finishGoogleWebCallback().then(ok=>{if(ok)router.replace('/');else setText('The sign-in attempt expired or was cancelled. Your local trips are safe.');}).catch(()=>setText('Could not connect your account. Try email sign-in or restart Google sign-in.'));
 },[]);
 return <View style={[ui.page,{padding:24,justifyContent:'center',gap:12}]}><Txt kind="headlineMd">Wayfinder account</Txt><Txt>{text}</Txt><ActionButton label="Back to my trips" onPress={()=>router.replace('/')}/></View>;
}
