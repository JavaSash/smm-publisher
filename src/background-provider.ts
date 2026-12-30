import {readFile} from "node:fs/promises";
import {resolve,relative,isAbsolute} from "node:path";
import type {BackgroundProvider} from "./cover-service.ts";
export class FileBackgroundProvider implements BackgroundProvider {
  private readonly root:string;
  private readonly paths:Readonly<Record<string,string>>;
  constructor(root:string,paths:Readonly<Record<string,string>>){this.root=resolve(root);this.paths={...paths};}
  async get(category:string):Promise<Buffer>{
    if(!Object.hasOwn(this.paths,category)) throw Error("Missing background mapping: "+category);
    const path=resolve(this.root,this.paths[category]);
    const rel=relative(this.root,path);
    if(!rel || rel===".." || rel.startsWith("../") || rel.startsWith("..\\") || isAbsolute(rel)) throw Error("Background outside project directory");
    const bytes=await readFile(path);
    if(bytes.length<4 || bytes[0]!==255 || bytes[1]!==216 || bytes.at(-2)!==255 || bytes.at(-1)!==217) throw Error("Invalid JPEG background: "+category);
    return bytes;
  }
}
