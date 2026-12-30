import type {ImageGenerator} from "./image-generator.ts";
import type {CoverStrategy,CoverPreparation,PublicationPost} from "./pipeline-contracts.ts";
export type CoverMode = "auto" | "static" | "compare";
export interface BackgroundProvider { get(category:string): Promise<Buffer> }
export class CoverError extends Error {
  readonly stage: "load-background" | "render-cover";
  constructor(stage: "load-background" | "render-cover", cause:unknown) {
    super(cause instanceof Error?cause.message:"Cover preparation failed",{cause});
    this.stage=stage;
  }
}
export class CoverService implements CoverPreparation {
  private readonly mode:CoverMode;
  private readonly generator:ImageGenerator;
  private readonly renderer:CoverStrategy;
  private readonly backgrounds:BackgroundProvider;
  constructor(mode:CoverMode,generator:ImageGenerator,renderer:CoverStrategy,backgrounds:BackgroundProvider) {
    if (!["auto","static","compare"].includes(mode)) throw Error("Invalid cover mode");
    this.mode=mode;this.generator=generator;this.renderer=renderer;this.backgrounds=backgrounds;
  }
  async prepare(post:PublicationPost,warn:(reason:string)=>Promise<void>):Promise<Buffer[]> {
    const covers:Buffer[]=[];
    const render=async(image:Buffer)=>{
      try { return await this.renderer.render(post,image); }
      catch(cause){throw new CoverError("render-cover",cause);}
    };
    if(this.mode!=="static"){
      let image:Buffer|undefined;
      try { if(!post.imagePrompt.trim()) throw Error("Missing image prompt"); image=await this.generator.generate(post.imagePrompt); }
      catch(cause){await warn(cause instanceof Error?cause.message:"Image generation failed");}
      if(image) covers.push(await render(image));
    }
    if(this.mode!=="auto" || !covers.length){
      let background:Buffer;
      try {background=await this.backgrounds.get(post.category);}
      catch(cause){throw new CoverError("load-background",cause);}
      covers.push(await render(background));
    }
    return covers;
  }
}
