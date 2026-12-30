import {readdir,readFile,writeFile,rename,unlink} from "node:fs/promises";
import {join,resolve} from "node:path";
import {randomUUID} from "node:crypto";
import {readDraft,markScheduled} from "./post-artifact.ts";
import type {PostRepository,PublicationPost} from "./pipeline-contracts.ts";

export class YamlPostRepository implements PostRepository {
  private readonly directory: string;
  private snapshots = new Map<number,{path:string;source:string;post:PublicationPost}>();
  constructor(aiModelsRoot: string) {
    this.directory = resolve(aiModelsRoot,"agents/posts/posted");
  }
  async pending(): Promise<PublicationPost[]> {
    this.snapshots.clear();
    const snapshots = new Map<number,{path:string;source:string;post:PublicationPost}>();
    const entries = await readdir(this.directory,{withFileTypes:true});
    for (const entry of entries.sort((a,b)=>a.name.localeCompare(b.name))) {
      if (!entry.name.endsWith(".yaml")) continue;
      if (!entry.isFile()) throw Error("Not a regular YAML file: "+entry.name);
      const path = join(this.directory,entry.name);
      try {
        const source = await readFile(path,"utf8");
        const parsed = readDraft(source,entry.name);
        if (!parsed) continue;
        if (snapshots.has(parsed.id)) throw Error("Duplicate post ID: "+parsed.id);
        const post = {id:parsed.id,category:parsed.category,title:parsed.title,imagePrompt:parsed.imagePrompt,message:parsed.vkMessage};
        // Validate that the status can be changed before any external operation.
        markScheduled(source,entry.name);
        snapshots.set(post.id,{path,source,post});
      } catch (cause) {
        throw Error(entry.name+": "+(cause instanceof Error?cause.message:"Unknown error"),{cause});
      }
    }
    this.snapshots = snapshots;
    return [...snapshots.values()].map(s=>s.post).sort((a,b)=>a.id-b.id);
  }
  async markScheduled(post: PublicationPost): Promise<void> {
    const snapshot = this.snapshots.get(post.id);
    if (!snapshot || snapshot.post !== post) throw Error("Post is not in the scanned queue");
    const current = await readFile(snapshot.path,"utf8");
    if (current !== snapshot.source) throw Error("Artifact changed after scan");
    const updated = markScheduled(current,snapshot.path);
    const temporary = snapshot.path+"."+randomUUID()+".tmp";
    await writeFile(temporary,updated,{flag:"wx"});
    try {
      if (await readFile(snapshot.path,"utf8") !== current) throw Error("Artifact changed before status write");
      await rename(temporary,snapshot.path);
    } finally { await unlink(temporary).catch(()=>{}); }
    this.snapshots.delete(post.id);
  }
}
