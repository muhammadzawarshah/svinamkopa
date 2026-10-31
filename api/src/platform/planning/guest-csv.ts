import { BadRequestException } from '@nestjs/common';
import { validatePlanningData } from './planning.fields';
/** RFC 4180 CSV: quoted commas, escaped quotes and embedded newlines. */
export function parseGuestCsv(csv: string): Record<string,unknown>[] {
  if(csv.length>1000000)throw new BadRequestException('CSV must be smaller than 1 MB');
  const rows:string[][]=[];let row:string[]=[],value='',quoted=false;
  const text=csv.replace(/^\uFEFF/,'');
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(c==='"'){if(quoted&&text[i+1]==='"'){value+='"';i++;}else if(!value||quoted)quoted=!quoted;else throw new BadRequestException('Invalid CSV quoting');}
    else if(c===','&&!quoted){row.push(value);value='';}
    else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(value);if(row.some(v=>v.trim()))rows.push(row);row=[];value='';}
    else value+=c;
  }
  if(quoted)throw new BadRequestException('CSV has an unclosed quoted field');
  row.push(value);if(row.some(v=>v.trim()))rows.push(row);
  if(rows.length<2||rows.length>501)throw new BadRequestException('Import between 1 and 500 guests at a time');
  const headers=rows.shift()!.map(v=>v.trim()==='name'?'title':v.trim());
  if(!headers.includes('title')||new Set(headers).size!==headers.length)throw new BadRequestException('CSV needs one unique title or name column');
  return rows.map((values,index)=>{
    if(values.length!==headers.length)throw new BadRequestException(`Row ${index+2} has the wrong number of columns`);
    const data=Object.fromEntries(headers.map((key,i)=>[key,values[i].trim()]));
    return validatePlanningData('guest',{rsvp:'pending',...data});
  });
}
