import {readFile} from "node:fs/promises";
import {resolve,relative,isAbsolute} from "node:path";
import {FileBackgroundProvider} from "./background-provider.ts";
import {categoryId} from "./cover-renderer.ts";
import type {CoverMode} from "./cover-service.ts";
import type {Schedule} from "./scheduler.ts";
export function projectPath(root:string,path:string):string {
 if(typeof path!=="string"||!path||isAbsolute(path))throw Error("Invalid project path");
 const result=resolve(root,path),rel=relative(root,result);
 if(!rel||rel===".."||rel.startsWith("../")||rel.startsWith("..\\")||isAbsolute(rel))throw Error("Path outside project");
 return result;
}
function mapping(value:unknown):Record<string,string>{
 if(!value||typeof value!=="object"||Array.isArray(value)||!Object.keys(value).length||!Object.values(value).every(v=>typeof v==="string"&&v.trim()))throw Error("Invalid category mapping");
 return value as Record<string,string>;
}
function minute(s:unknown):number{
 if(typeof s!=="string"||!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(s))throw Error("Invalid schedule time");
 const [h,m]=s.split(":").map(Number);return h*60+m;
}
function window(w:any):[number,number]{const a=minute(w?.from),b=minute(w?.to);if(a>b)throw Error("Invalid schedule window");return [a,b];}
export async function loadProject(configRoot:string,id:string,override?:CoverMode){
 if(!/^[a-z0-9][a-z0-9-]*$/.test(id))throw Error("Invalid project ID");
 const root=resolve(configRoot,id),raw=JSON.parse(await readFile(resolve(root,"project.json"),"utf8"));
 if(typeof raw.name!=="string"||!raw.name.trim()||!["auto","static","compare"].includes(raw.coverMode)||raw.imageProvider!=="cloudflare"||raw.publisher!=="vk")throw Error("Invalid project configuration");
 const mode:CoverMode=override??raw.coverMode;
 if(!["auto","static","compare"].includes(mode))throw Error("Invalid cover mode");
 const brand=projectPath(root,raw.brand),categories=mapping(raw.categories),backgrounds=mapping(raw.backgrounds);
 const design=JSON.parse(await readFile(brand,"utf8"));
 const provider=new FileBackgroundProvider(root,backgrounds);
 for(const key of Object.keys(categories)){categoryId(design,key,categories);projectPath(root,backgrounds[key]);await provider.get(key);}
 if(Object.keys(backgrounds).some(k=>!Object.hasOwn(categories,k)))throw Error("Unexpected background category");
 const s=raw.schedule;
 if(s?.timezone!=="Europe/Moscow"||!Number.isSafeInteger(s.intervalDays)||s.intervalDays<1)throw Error("Unsupported timezone or invalid interval");
 const schedule:Schedule={intervalDays:s.intervalDays,weekdays:window(s.weekdays),weekends:window(s.weekends)};
 return {name:raw.name as string,mode,brand,categories,provider,schedule};
}
