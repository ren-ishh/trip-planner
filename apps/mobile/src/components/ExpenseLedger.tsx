import {useState} from 'react';
import {View} from 'react-native';
import {randomUUID} from 'expo-crypto';
import {emptyLedger,newExpense,rupees,settleExpenses} from '@/services/expenses';
import {useTripStore} from '@/store/tripStore';
import {shareText} from '@/services/shareText';
import {Alert} from '@/services/dialog';
import {usePlan} from './TripContext';
import {ActionButton} from './ActionButton';
import {Chip,Field,Tap,Txt,ui} from './Wayfinder';

export function ExpenseLedger(){
 const {trip,kit}=usePlan();const edit=useTripStore(s=>s.editKit);
 const ledger=kit?.expenseLedger??emptyLedger();
 const result=settleExpenses(ledger);
 const [open,setOpen]=useState(false),[name,setName]=useState(''),[title,setTitle]=useState(''),[amount,setAmount]=useState(''),[payer,setPayer]=useState('');
 const [split,setSplit]=useState<string[]>([]);
 const who=(id:string)=>ledger.people.find(p=>p.id===id)?.name??'Traveler';
 const participants=split.length?split:ledger.people.map(p=>p.id);
 const value=newExpense(amount);
 async function person(){
  const chosen=name.trim();if(!chosen||ledger.people.length>=100||ledger.people.some(p=>p.name.toLowerCase()===chosen.toLowerCase()))return;
  if(await edit(trip.id,k=>({...k,expenseLedger:{...(k.expenseLedger??emptyLedger()),people:[...(k.expenseLedger?.people??[]),{id:randomUUID(),name:chosen}]}})))setName('');
 }
 async function add(){
  if(!title.trim()||value===null||!ledger.people.some(p=>p.id===payer)||!participants.length||ledger.expenses.length>=250)return;
  if(await edit(trip.id,k=>({...k,expenseLedger:{...(k.expenseLedger??emptyLedger()),expenses:[...(k.expenseLedger?.expenses??[]),{id:randomUUID(),title:title.trim(),amount:value,paidBy:payer,split:participants}]}}))){
   setTitle('');setAmount('');setSplit([]);
  }
 }
 return <View style={[ui.card,{padding:14,gap:8}]}>
  <Tap style={ui.between} onPress={()=>setOpen(!open)} accessibilityState={{expanded:open}}><Txt kind="titleMd">Split actual expenses</Txt><Txt>{open?'−':'+'}</Txt></Tap>
  {open&&<>
    <Txt kind="bodySm">Private on this device. Enter who paid and who shares each cost. Settlements are suggestions, not payments.</Txt>
    <View style={ui.row}><Field style={ui.flex} accessibilityLabel="Traveler name" placeholder="Name" value={name} onChangeText={setName} maxLength={50}/><Tap onPress={()=>void person()}><Txt style={ui.accent}>Add</Txt></Tap></View>
    {!!ledger.people.length&&<>
      <Field accessibilityLabel="Expense name" placeholder="Hotel, food, fuel…" value={title} onChangeText={setTitle} maxLength={100}/>
      <Field accessibilityLabel="Expense amount" placeholder="Amount in ₹" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" maxLength={12}/>
      <Txt kind="labelMd">Paid by</Txt><View style={ui.wrap}>{ledger.people.map(p=><Chip key={p.id} label={p.name} active={payer===p.id} onPress={()=>setPayer(p.id)}/>)}</View>
      <Txt kind="labelMd">Split among · {participants.length} selected</Txt>
      <View style={ui.wrap}>{ledger.people.map(p=><Chip key={p.id} label={p.name} active={participants.includes(p.id)} onPress={()=>setSplit(participants.includes(p.id)?participants.length>1?participants.filter(id=>id!==p.id):participants:[...participants,p.id])}/>)}</View>
      <ActionButton label="Add expense" disabled={!title.trim()||value===null||!payer} onPress={()=>void add()}/>
    </>}
    {ledger.expenses.map(e=><View key={e.id} style={[ui.between,ui.line]}>
      <View style={ui.flex}><Txt kind="labelLg">{e.title} · {rupees(e.amount)}</Txt><Txt kind="bodySm">Paid by {who(e.paidBy)} · {e.split.length} people</Txt></View>
      <Tap onPress={()=>Alert.alert('Remove expense?','Settlements will be recalculated.',[{text:'Keep'},{text:'Remove',style:'destructive',onPress:()=>void edit(trip.id,k=>({...k,expenseLedger:{...(k.expenseLedger??emptyLedger()),expenses:(k.expenseLedger?.expenses??[]).filter(x=>x.id!==e.id)}}))}])}><Txt style={ui.accent}>Remove</Txt></Tap>
    </View>)}
    {!!ledger.expenses.length&&<>
      <Txt kind="titleMd">Total · {rupees(result.total)}</Txt>
      <Txt kind="labelLg">Suggested settlements</Txt>
      {result.payments.length?result.payments.map((p,i)=><Txt key={i} kind="bodyMd">{who(p.from)} → {who(p.to)} · {rupees(p.paise)}</Txt>):<Txt kind="bodySm">Everyone is settled.</Txt>}
      <ActionButton secondary label="Share settlement summary" onPress={()=>Alert.alert('Share private expense information?','Only send this to people you choose.',[{text:'Cancel'},{text:'Share',onPress:()=>void shareText(trip.title+' · Expenses\nTotal '+rupees(result.total)+'\n'+result.payments.map(p=>who(p.from)+' → '+who(p.to)+' '+rupees(p.paise)).join('\n'))}])}/>
    </>}
  </>}
 </View>;
}
