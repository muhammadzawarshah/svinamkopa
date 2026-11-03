export type WeddingBudget={id:string;name:string;weddingDate:string|null;status:string;total:number|null;paid:number;remaining:number;overpaid:number;version:number;currency:string};
export type BudgetOverview={weddings:WeddingBudget[];summary:{total:number;paid:number;remaining:number;overpaid:number};currency:string};
export type WeddingPayment={id:string;amount:number;kind:'payment'|'refund';paidOn:string;method:string;note:string;createdAt:string;voidedAt:string|null};
export type WeddingPaymentInput={requestId:string;amount:number;kind:'payment'|'refund';paidOn:string;method:string;note:string};
/** Parse decimal euros without floating point rounding or accepting scientific notation. */
export function euroCents(text:string):number|null{
 const value=text.trim().replace(',','.');
 if(!/^\d+(?:\.\d{1,2})?$/.test(value))return null;
 const [whole,fraction='']=value.split('.');const cents=Number(whole)*100+Number(fraction.padEnd(2,'0'));
 return Number.isSafeInteger(cents)&&cents<=100000000000?cents:null;
}
