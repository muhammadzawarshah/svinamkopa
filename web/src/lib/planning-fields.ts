export type PlanningKind = 'task'|'vendor'|'budget'|'guest'|'timeline'|'appointment'|'document'|'decision'|'lead'|'file';
export type Field = {key:string;label:string;type?:'text'|'textarea'|'email'|'tel'|'datetime-local'|'money'|'person'|'vendor'|'select';options?:string[];required?:boolean};
const title:Field={key:'title',label:'Title / name',required:true};
const field=(key:string,label:string,type:Field['type']='text'):Field=>({key,label,type});
const select=(key:string,label:string,options:string[]):Field=>({key,label,type:'select',options});
const currency=select('currency','Currency',['EUR','USD','GBP','PKR']);
const assignee=field('assigneeId','Responsible person','person');
const notes=field('notes','Notes','textarea');
const due=field('dueAt','Due date and time','datetime-local');
export const planningLabels:Record<PlanningKind,string>={task:'Tasks',vendor:'Vendors',budget:'Budget',guest:'Guests & seating',timeline:'Wedding-day timeline',appointment:'Appointments',document:'Proposals, contracts & invoices',decision:'Couple decisions',lead:'Enquiries',file:'Files'};
export const planningFields:Record<PlanningKind,Field[]>={
 task:[title,field('description','Details','textarea'),select('status','Status',['todo','in_progress','done']),select('priority','Priority',['normal','high','low']),due,assignee,field('category','Category')],
 vendor:[{...title,label:'Vendor / company'},field('category','Service category'),field('contactName','Contact person'),field('email','Email','email'),field('phone','Phone','tel'),select('status','Booking status',['shortlisted','contacted','booked','cancelled']),field('quoteAmount','Quoted amount','money'),field('depositPaid','Deposit paid','money'),field('balanceDue','Balance due','money'),currency,due,field('arrivalAt','Wedding-day arrival','datetime-local'),notes],
 budget:[title,field('category','Category'),field('vendorId','Linked vendor','vendor'),field('estimate','Estimated cost','money'),field('actual','Actual / agreed cost','money'),field('paid','Amount paid','money'),currency,due,notes],
 guest:[{...title,label:'Guest full name'},field('email','Email','email'),field('phone','Phone','tel'),field('household','Household / invitation group'),select('rsvp','RSVP',['pending','attending','declined']),field('plusOne','Named plus-one'),field('meal','Meal choice'),field('dietary','Dietary requirements'),field('tableName','Table / seating assignment'),field('events','Events invited to'),notes],
 timeline:[title,{...field('startAt','Start time','datetime-local'),required:true},field('endAt','End time','datetime-local'),assignee,field('vendorId','Responsible vendor','vendor'),field('location','Location'),select('status','Status',['planned','confirmed','done']),notes],
 appointment:[title,{...field('startAt','Starts','datetime-local'),required:true},field('endAt','Ends','datetime-local'),assignee,field('location','Location / meeting link'),select('status','Status',['scheduled','completed','cancelled']),notes],
 document:[title,{...select('documentType','Document type',['proposal','contract','invoice']),required:true},{...field('content','Scope, terms or invoice line details','textarea'),required:true},field('amount','Planning-service amount','money'),currency,due,select('status','Status',['draft','sent','paid','cancelled']),field('invoiceNumber','Invoice / reference number'),field('paidAt','Payment received at','datetime-local'),field('paymentMethod','Payment method'),field('paymentReference','Bank / provider transaction reference'),assignee],
 decision:[title,field('description','What needs approval?','textarea'),due,assignee,select('status','Status',['pending']),notes],
 lead:[{...title,label:'Couple / enquiry name'},field('email','Email','email'),field('phone','Phone','tel'),field('weddingDate','Proposed wedding date','datetime-local'),field('estimatedBudget','Estimated budget','money'),currency,select('stage','Stage',['new','contacted','consultation','proposal','booked','lost']),field('nextFollowUpAt','Next follow-up','datetime-local'),assignee,notes],
 file:[title,field('description','Description','textarea')],
};
