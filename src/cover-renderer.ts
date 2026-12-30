import {chromium} from "playwright";
import {readFile} from "node:fs/promises";
import type {CoverStrategy} from "./pipeline-contracts.ts";

const defaultNames = {AI:"ИИ", TECH:"Разработка", DEV_DIARY:"Wimme", PERSONAL_FINANCE:"Финансы"};
export function categoryId(project: {categories: {id:string;name:string}[]}, category: string, names:Readonly<Record<string,string>>=defaultNames): string {
  if (!Object.hasOwn(names,category)) throw Error("Unknown brand category: "+category);
  const matches = project.categories.filter(c => c.name === names[category]);
  if (matches.length !== 1) throw Error("Missing or ambiguous brand category: " + category);
  return matches[0].id;
}

export class CoverRenderer implements CoverStrategy {
  private readonly url: URL;
  private readonly brandFile: string | URL;
  private readonly names:Readonly<Record<string,string>>;
  constructor(url = "http://127.0.0.1:4173/design-constructor/", brandFile: string | URL = new URL("../config/code-and-wallet/brand.json",import.meta.url), names:Readonly<Record<string,string>>=defaultNames) {
    this.brandFile = brandFile;
    this.names = {...names};
    this.url = new URL(url);
    if (this.url.protocol !== "http:" || !["127.0.0.1","localhost"].includes(this.url.hostname)) throw Error("Local renderer required");
    this.url.searchParams.set("render","1");
  }
  async render(post: {category:string;title:string}, image: Buffer): Promise<Buffer> {
    if (!post.title.trim() || image.length < 4 || image[0] !== 255 || image[1] !== 216) throw Error("Invalid cover input");
    const project = JSON.parse(await readFile(this.brandFile,"utf8"));
    const request = {project, categoryId:categoryId(project,post.category,this.names), title:post.title,image:"data:image/jpeg;base64,"+image.toString("base64")};
    const browser = await chromium.launch({headless:true});
    try {
      const page = await browser.newPage({viewport:{width:1920,height:1080},serviceWorkers:"block"});
      await page.goto(this.url.href,{timeout:30000});
      await page.waitForFunction(()=>typeof (window as any).renderCover==="function",undefined,{timeout:30000});
      const result = await page.evaluate(async request => {
        return await Promise.race([(window as any).renderCover(request),new Promise((_,reject)=>setTimeout(()=>reject(Error("Render timeout")),30000))]);
      },request) as string;
      const prefix = "data:image/jpeg;base64,";
      if (typeof result !== "string" || !result.startsWith(prefix)) throw Error("Invalid renderer output");
      const bytes = Buffer.from(result.slice(prefix.length),"base64");
      if (bytes.length < 4 || bytes[0] !== 255 || bytes[1] !== 216 || bytes.at(-2)!==255 || bytes.at(-1)!==217) throw Error("Invalid JPEG");
      return bytes;
    } finally { await browser.close(); }
  }
}
