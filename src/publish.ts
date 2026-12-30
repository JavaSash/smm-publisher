import {parseArgs} from "node:util";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {loadProject} from "./project-config.ts";
import {CoverService} from "./cover-service.ts";
import type {CoverMode} from "./cover-service.ts";
import {CoverRenderer} from "./cover-renderer.ts";
import {CloudflareImageGenerator} from "./image-generator.ts";
import {YamlPostRepository} from "./post-repository.ts";
import {DryRunRepository,DryRunPublisher,ConsoleNotifier} from "./dry-run.ts";
import {PublicationPipeline} from "./publication-pipeline.ts";
import {nextPublication} from "./scheduler.ts";
import {readFile} from "node:fs/promises";
function positive(value:string|undefined){if(value===undefined)return undefined;if(!/^\d+$/.test(value)||!Number.isSafeInteger(Number(value))||Number(value)<1)throw Error("Invalid positive integer argument");return Number(value);}
async function main(){
 const {values:v}=parseArgs({options:{project:{type:"string"},"dry-run":{type:"boolean"},"post-id":{type:"string"},"cover-mode":{type:"string"},limit:{type:"string"},"ai-models-root":{type:"string"},history:{type:"string"},output:{type:"string"}},strict:true});
 if(!v["dry-run"]||!v.project)throw Error("Required: --project ID --dry-run (live publication disabled)");
 const root=fileURLToPath(new URL("../",import.meta.url));
 const config=await loadProject(resolve(root,"config"),v.project,v["cover-mode"] as CoverMode|undefined);
 const history:unknown=v.history?JSON.parse(await readFile(v.history,"utf8")):[];
 if(!Array.isArray(history)||!history.every(n=>Number.isSafeInteger(n)&&n>=0&&n<=253402289999))throw Error("History must be an array of Unix seconds");
 const repository=new DryRunRepository(new YamlPostRepository(v["ai-models-root"]??resolve(root,"../ai-models")),positive(v["post-id"]),positive(v.limit));
 const notifier=new ConsoleNotifier();
 const generator={generate:async(prompt:string)=>new CloudflareImageGenerator(process.env.CLOUDFLARE_ACCOUNT_ID??"",process.env.CLOUDFLARE_API_TOKEN??"").generate(prompt)};
 const covers=new CoverService(config.mode,generator,new CoverRenderer(undefined,config.brand,config.categories),config.provider);
 const publisher=new DryRunPublisher(resolve(v.output??resolve(root,"output"),v.project),history,config.mode,notifier.warnings);
 const count=await new PublicationPipeline(config.name,{repository,covers,publisher,notifier,scheduler:{next:dates=>nextPublication(dates,undefined,undefined,config.schedule)}}).run();
 console.log("Dry-run prepared "+count+" post(s); YAML unchanged.");
}
main().catch(e=>{console.error(e instanceof Error?e.message:"Unknown error");process.exitCode=1;});
