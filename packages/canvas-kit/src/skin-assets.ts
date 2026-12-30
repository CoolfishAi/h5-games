import {
  AssetLoader,
  type AssetImageLike,
  type AssetLoaderOptions,
  type AssetLoadReport,
} from "./assets.js";

export interface SkinSpriteBankOptions extends AssetLoaderOptions {
  readonly loader?: AssetLoader;
  readonly onUpdate?: (
    images: ReadonlyMap<string, AssetImageLike>,
    report: AssetLoadReport,
  ) => void;
}

export class SkinSpriteBank {
  private readonly loader: AssetLoader;
  private readonly onUpdate?: SkinSpriteBankOptions["onUpdate"];
  private readonly activeImages = new Map<string, AssetImageLike>();
  private loadSeq = 0;
  private disposed = false;

  constructor(options: SkinSpriteBankOptions = {}) {
    this.loader = options.loader ?? new AssetLoader(options);
    this.onUpdate = options.onUpdate;
  }

  getVersion(): number {
    return this.loadSeq;
  }

  get(key: string): AssetImageLike | undefined {
    return this.activeImages.get(key);
  }

  getAll(): ReadonlyMap<string, AssetImageLike> {
    return this.activeImages;
  }

  async sync(manifest: Readonly<Record<string, string>>): Promise<boolean> {
    if (this.disposed) {
      return false;
    }

    const filtered: Record<string, string> = {};
    for (const [key, rawUrl] of Object.entries(manifest)) {
      const trimmed = rawUrl.trim();
      if (trimmed.length > 0) {
        filtered[key] = trimmed;
      }
    }

    this.loadSeq += 1;
    const seq = this.loadSeq;

    if (Object.keys(filtered).length === 0) {
      this.activeImages.clear();
      const emptyReport: AssetLoadReport = {
        images: new Map(),
        entries: new Map(),
        loadedCount: 0,
        failedCount: 0,
        totalCount: 0,
      };
      this.onUpdate?.(this.activeImages, emptyReport);
      return true;
    }

    const report = await this.loader.load(filtered);
    if (this.disposed || seq !== this.loadSeq) {
      return false;
    }

    this.activeImages.clear();
    for (const [key, image] of report.images.entries()) {
      this.activeImages.set(key, image);
    }
    this.onUpdate?.(this.activeImages, report);
    return true;
  }

  clear(): void {
    this.loadSeq += 1;
    this.activeImages.clear();
  }

  dispose(): void {
    this.disposed = true;
    this.loadSeq += 1;
    this.activeImages.clear();
    this.loader.clear();
  }
}
