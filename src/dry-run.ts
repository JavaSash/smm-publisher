import {mkdir,writeFile,rename,rm,access} from "node:fs/promises";
import {join} from "node:path";
import {randomUUID} from "node:crypto";
import type {Publisher,Publication,PostRepository,PublicationPost,Notifier,WarningNotice} from "./pipeline-contracts.ts";
import type {CoverMode} from "./cover-service.ts";
export class DryRunRepository implements PostRepository {
 private readonly source:PostRepository;private readonly id?:number;private readonly limit?:number;
 constructor(source:PostRepository,id?:number,limit?:number){this.source=source;this.id=id;this.limit=limit;}
 async pending(){const all=await this.source.pending();const selected=this.id===undefined?all:all.filter(p=>p.id===this.id);if(this.id!==undefined&&!selected.length)throw Error("Requested DRAFT post not found in posted");return selected.slice(0,this.limit);}
 async markScheduled(_post:PublicationPost){} // Intentionally never delegates writes.
}
export class ConsoleNotifier implements Notifier {
 readonly warnings=new Map<number,WarningNotice>();
 async warning(n:WarningNotice){this.warnings.set(n.post.id,n);console.warn(JSON.stringify(n));}
 async failure(n:Parameters<Notifier["failure"]>[0]){console.error(JSON.stringify(n));}
}
export class DryRunPublisher implements Publisher {
 private readonly root:string;private readonly history:readonly number[];private readonly mode:CoverMode;private readonly warnings:ReadonlyMap<number,WarningNotice>;
 constructor(root:string,history:readonly number[],mode:CoverMode,warnings:ReadonlyMap<number,WarningNotice>){this.root=root;this.history=history;this.mode=mode;this.warnings=warnings;}
 async getPublicationDates(){return [...this.history];}
 async schedule(p:Publication){
  await mkdir(this.root,{recursive:true});
  const id=String(p.postId).padStart(3,"0"),dest=join(this.root,id),temp=join(this.root,"."+id+"-"+randomUUID());
  try{await access(dest);throw Error("Output already exists: "+dest);}catch(e){if((e as NodeJS.ErrnoException).code!=="ENOENT")throw e;}
  const warning=this.warnings.get(p.postId),fallback=!!warning;
  const names=this.mode==="compare"&&!fallback?["cover-ai.jpg","cover-static.jpg"]:[this.mode==="static"||fallback?"cover-static.jpg":"cover-ai.jpg"];
  if(names.length!==p.covers.length)throw Error("Unexpected cover count");
  await mkdir(temp);
  try{
   for(let i=0;i<names.length;i++)await writeFile(join(temp,names[i]),p.covers[i],{flag:"wx"});
   await writeFile(join(temp,"message.txt"),p.message,{flag:"wx"});
   await writeFile(join(temp,"publication.json"),JSON.stringify({postId:p.postId,publishDate:p.publishDate,publishDateUtc:new Date(p.publishDate*1000).toISOString(),coverMode:this.mode,fallback,warning:warning?.reason,covers:names,dryRun:true},null,2)+"\n",{flag:"wx"});
   await rename(temp,dest);
  }finally{await rm(temp,{recursive:true,force:true});}
  return {externalId:"dry-run-"+id};
 }
}
