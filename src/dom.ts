export function byId<T extends HTMLElement=HTMLElement>(id:string) {
  return document.getElementById(id)! as T
}
export const buttons=(selector:string)=>Array.from(document.querySelectorAll<HTMLButtonElement>(selector))
export function text(id:string,val:string) {
  const el=byId(id)
  if(el.textContent!==val)el.textContent=val
}
export function pressed(element:HTMLElement,state:boolean) {
  element.setAttribute('aria-pressed',String(state))
}
export function title(id:string,label:string,shortcut='') {
  const el=byId(id)
  el.title=label+shortcut
  el.setAttribute('aria-label',label)
}
export function timecode(value:number) {
  const n=Math.floor(Math.max(0,value))
  const two=(x:number)=>String(x).padStart(2,'0')
  return (n>=3600?two(Math.floor(n/3600))+':':'')+two(Math.floor(n/60)%60)+':'+two(n%60)
}
export function range(id:string,value:number,format?:string) {
  const el=byId<HTMLInputElement>(id)
  el.value=String(value)
  const fill=(value-Number(el.min))/(Number(el.max)-Number(el.min))
  el.style.setProperty('--fill',fill*100+'%')
  text(id+'-value',format??Math.round(value)+'%')
}
let toastTimer=0
export function toast(message:string,seconds=2.7) {
  clearTimeout(toastTimer)
  text('status',message)
  byId('status').hidden=false
  toastTimer=window.setTimeout(()=>byId('status').hidden=true,seconds*1000)
}
export function warn(error:unknown) {
  console.error(error)
  toast(error instanceof Error ? error.message : '请重新启动直播间',5)
}
export function download(blob:Blob) {
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob)
  a.download='鲸眠-'+new Date().toISOString().replaceAll(/[:.]/g,'-')+'.wav'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
