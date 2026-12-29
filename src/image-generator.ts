export interface ImageGenerator {
  generate(prompt: string): Promise<Buffer>;
}

export class CloudflareImageGenerator implements ImageGenerator {
  private readonly accountId: string;
  private readonly token: string;
  private readonly request: typeof fetch;
  constructor(
    accountId: string,
    token: string,
    request: typeof fetch = fetch,
  ) {
    this.accountId = accountId;
    this.token = token;
    this.request = request;
    if (!/^[a-f0-9]{32}$/i.test(accountId) || !token.trim()) {
      throw new Error("Missing or invalid Cloudflare credentials");
    }
  }

  async generate(prompt: string): Promise<Buffer> {
    if (!prompt.trim()) throw new Error("Prompt is empty");
    const response = await this.request(
      `https://api.cloudflare.com/client/v4/accounts/${this.accountId}/ai/run/@cf/black-forest-labs/flux-1-schnell`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, steps: 4 }),
        signal: AbortSignal.timeout(120_000),
      },
    );
    if (!response.ok) throw new Error(`Cloudflare HTTP ${response.status}`);
    const body = await response.json();
    if (body?.success !== true || typeof body.result?.image !== "string") {
      throw new Error("Cloudflare did not return a successful image response");
    }
    const encoded = body.result.image;
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded) || encoded.length % 4 !== 0) {
      throw new Error("Invalid image Base64");
    }
    const image = Buffer.from(encoded, "base64");
    if (image.length < 4 || image[0] !== 255 || image[1] !== 216 ||
        image.at(-2) !== 255 || image.at(-1) !== 217) {
      throw new Error("Expected JPEG image");
    }
    return image;
  }
}
