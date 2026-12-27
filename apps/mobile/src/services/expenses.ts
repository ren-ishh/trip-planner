import { z } from 'zod';
import { parseRupees } from './groupBudget';
export const ledgerSchema=z.object({
 people:z.array(z.object({id:z.string().uuid(),name:z.string().trim().min(1).max(50)})).max(100),
 expenses:z.array(z.object({id:z.string().uuid(),title:z.string().trim().min(1).max(100),paidBy:z.string().uuid(),amount:z.number().int().positive().max(100000000),split:z.array(z.string().uuid()).min(1).max(100)})).max(250),
}).superRefine((ledger,ctx)=>{
 const people=new Set(ledger.people.map(p=>p.id)),expenses=new Set(ledger.expenses.map(e=>e.id));
 if(people.size!==ledger.people.length||expenses.size!==ledger.expenses.length)ctx.addIssue({code:'custom',message:'Duplicate entries.'});
 for(const e of ledger.expenses)if(!people.has(e.paidBy)||e.split.some(id=>!people.has(id))||new Set(e.split).size!==e.split.length)ctx.addIssue({code:'custom',message:'Check participants.'});
});
export type Ledger=z.infer<typeof ledgerSchema>;
export const emptyLedger=():Ledger=>({people:[],expenses:[]});
export function newExpense(amount:string){
 const paise=parseRupees(amount);return paise!==null&&paise>0&&paise<=100000000?paise:null;
}
export function settleExpenses(input:Ledger){
 const ledger=ledgerSchema.parse(input);
 const balance=new Map(ledger.people.map(p=>[p.id,0]));
 let total=0;
 for(const expense of ledger.expenses){
  total+=expense.amount;
  balance.set(expense.paidBy,balance.get(expense.paidBy)!+expense.amount);
  const split=[...expense.split].sort();
  const equal=Math.floor(expense.amount/split.length),remainder=expense.amount%split.length;
  split.forEach((id,index)=>balance.set(id,balance.get(id)!-equal-(index<remainder?1:0)));
 }
 const creditors=[...balance].filter(([,v])=>v>0).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
 const debtors=[...balance].filter(([,v])=>v<0).map(([id,v])=>[id,-v] as [string,number]).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
 const payments:{from:string;to:string;paise:number}[]=[];
 let c=0,d=0;
 while(c<creditors.length&&d<debtors.length){
  const amount=Math.min(creditors[c][1],debtors[d][1]);payments.push({from:debtors[d][0],to:creditors[c][0],paise:amount});
  creditors[c][1]-=amount;debtors[d][1]-=amount;
  if(!creditors[c][1])c++;if(!debtors[d][1])d++;
 }
 return {total,balance,payments};
}
export const rupees=(p:number)=>'₹'+(p/100).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
