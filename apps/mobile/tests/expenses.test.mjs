import {test,expect} from 'vitest';
import {randomUUID} from 'node:crypto';
import {settleExpenses,newExpense} from '../src/services/expenses';
test('exact paise splits settle only net balances and handle uneven fractions',()=>{
 const ids=[randomUUID(),randomUUID(),randomUUID()].sort();const people=ids.map((id,index)=>({id,name:'Friend '+index}));
 const e={id:randomUUID(),title:'Cost',paidBy:ids[0],amount:100,split:ids};
 const result=settleExpenses({people,expenses:[e]});
 expect(result.total).toBe(100);
 expect([...result.balance.values()].reduce((a,b)=>a+b,0)).toBe(0);
 expect(result.payments.reduce((a,b)=>a+b.paise,0)).toBe(66);
 expect(newExpense('1.01')).toBe(101);expect(newExpense('-1')).toBeNull();
});
