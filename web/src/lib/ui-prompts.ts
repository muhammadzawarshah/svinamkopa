import {translateUiText} from './platform-i18n';
const localize=(message:string)=>translateUiText(document.documentElement.lang==='lv'?'lv':'en',message);
export const confirmUi=(message:string)=>window.confirm(localize(message));
export const alertUi=(message:string)=>window.alert(localize(message));
